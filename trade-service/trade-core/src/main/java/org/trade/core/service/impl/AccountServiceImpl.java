/*
 *      Copyright (c) 2018-2028, Chill Zhuang All rights reserved.
 *
 *  Redistribution and use in source and binary forms, with or without
 *  modification, are permitted provided that the following conditions are met:
 *
 *  Redistributions of source code must retain the above copyright notice,
 *  this list of conditions and the following disclaimer.
 *  Redistributions in binary form must reproduce the above copyright
 *  notice, this list of conditions and the following disclaimer in the
 *  documentation and/or other materials provided with the distribution.
 *  Neither the name of the dreamlu.net developer nor the names of its
 *  contributors may be used to endorse or promote products derived from
 *  this software without specific prior written permission.
 *  Author: Chill 庄骞 (smallchill@163.com)
 */
package org.trade.core.service.impl;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.alibaba.nacos.common.utils.StringUtils;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import io.jsonwebtoken.lang.Assert;
import lombok.extern.slf4j.Slf4j;
import org.springblade.common.cache.CacheKeys;
import org.springblade.common.constant.RabbitMqConstant;
import org.springblade.common.constant.RedisKey;
import org.springblade.common.constant.RedisLockConstant;
import org.springblade.common.enums.MessagePushEnum;
import org.springblade.common.utils.I18nUtil;
import org.springblade.common.vo.TemplateEmailVO;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.redis.lock.LockType;
import org.springblade.core.redis.lock.RedisLock;
import org.springblade.core.redis.lock.RedisLockClient;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.BeanUtil;
import org.springblade.core.tool.utils.SpringUtil;
import org.springblade.plugin.message.vo.TemplateMessageVO;
import org.springblade.system.entity.User;
import org.springblade.system.feign.IUserClient;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.trade.core.entity.*;
import org.trade.core.enums.*;
import org.trade.core.mapper.AccountMapper;
import org.trade.core.service.*;
import org.trade.core.serviceUtils.*;
import org.trade.core.vo.DepositParamVO;
import org.trade.core.vo.SocialProfitVO;
import org.trade.core.vo.detail.AccountCountVO;
import org.trade.core.vo.page.AccountPageVO;
import org.trade.core.vo.page.SymbolsPageVO;
import org.trade.core.vo.save.AccountCreateVO;
import org.trade.core.vo.save.AccountMoneyTransferVO;
import org.trade.core.vo.save.AccountUpdateVO;
import org.trade.core.vo.save.HandRechargeVO;
import org.trade.core.vo.search.AccountSearchVO;
import org.trade.core.vo.ws.WsAccountSyncVO;
import org.trade.listener.feign.IOrderListenerClient;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 交易账户 服务实现类
 *
 * @author trade
 * @since 2024-04-24
 */
@Slf4j
@Service
public class AccountServiceImpl extends ServiceImpl<AccountMapper, AccountEntity> implements IAccountService {

	@Autowired
	private RedisTemplate redisTemplate;
	@Autowired
	private IRedisService redisService;
	@Autowired
	private ICacheService cacheService;
	@Autowired
	private IMarginService marginService;
	@Autowired
	private ISymbolConfService symbolConfService;

	@Value("${sms.open}")
	private Boolean smsOpen;

	@Autowired
	private RabbitTemplate rabbitTemplate;
	@Autowired
	private IAccountGroupService accountGroupService;
	@Autowired
	private org.trade.core.parity.service.AccountAutomation accountAutomation;
	@Autowired
	private IMoneyRecordsService moneyRecordsService;
	@Autowired
	private IWsInfoSyncService wsInfoSyncService;
	@Autowired
	private IOrderListenerClient orderListenerClient;
	@Autowired
	private ISendMessageService sendMessageService;
	@Autowired(required = false)
	private RedisLockClient redisLockClient;

	@Autowired
	private IUserClient userClient;

	/**
	 * 保证金是否充足
	 *
	 * @param accountId
	 * @param marginType
	 * @param tradeRecordList
	 * @return
	 */
	@Override
	public Boolean isSufficientMargin(Long accountId, MarginType marginType, List<TradeRecordsEntity> tradeRecordList) {
		AccountEntity account = getAccount(accountId);
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		AccountGroupEntity accountGroup = accountGroupService.getAccountGroup(account.getAccountGroupId());
		Assert.notNull(accountGroup, I18nUtil.language("validate.not_null", "accountGroup"));

		return isSufficientMargin(account, accountGroup, marginType, tradeRecordList);
	}

	/**
	 * 保证金是否充足
	 *
	 * @param account
	 * @param accountGroup
	 * @param marginType
	 * @param tradeRecordList
	 * @return
	 */
	@Override
	public Boolean isSufficientMargin(AccountEntity account, AccountGroupEntity accountGroup, MarginType marginType, List<TradeRecordsEntity> tradeRecordList) {
		Long accountId = account.getId();
		//【计算未实现的盈利/亏损】
		BigDecimal accountMoney = account.getMoney();
		if (accountGroup.getUsableAdvanceCharge() == UsableAdvanceCharge.PROFIT_LOSS) {
			R<BigDecimal> accountProfitR = orderListenerClient.accountProfit(accountId);
			if (accountProfitR.isSuccess())
				accountMoney = accountMoney.add(accountProfitR.getData());
		}

		BigDecimal margin = account.getMargin();
		BigDecimal isolatedMargin = account.getIsolatedMargin();
		if (marginType == MarginType.CROSS_MARGIN) {
			// 全仓，加入新订单重新计算保证金
			margin = marginService.accountCrossMargin(accountId, tradeRecordList);
		} else {
			// 逐仓，加入新订单重新计算保证金
			isolatedMargin = marginService.accountIsolatedMargin(accountId, tradeRecordList);
		}

		return accountMoney.compareTo(margin.add(isolatedMargin)) >= 0;
	}

	@Override
	public MarginPrecheckResult checkSufficientMargin(AccountEntity account, AccountGroupEntity accountGroup, MarginType marginType,
													  List<TradeRecordsEntity> tradeRecordList, String symbolMarginExchangeRate) {
		Long accountId = account.getId();
		//【计算未实现的盈利/亏损】
		BigDecimal accountMoney = account.getMoney();
		BigDecimal accountProfit = null;
		boolean accountProfitLoaded = false;
		if (accountGroup.getUsableAdvanceCharge() == UsableAdvanceCharge.PROFIT_LOSS) {
			R<BigDecimal> accountProfitR = orderListenerClient.accountProfit(accountId);
			if (accountProfitR != null && accountProfitR.isSuccess() && accountProfitR.getData() != null) {
				accountProfit = accountProfitR.getData();
				accountMoney = accountMoney.add(accountProfit);
			}
			accountProfitLoaded = true;
		}

		BigDecimal margin = account.getMargin();
		BigDecimal isolatedMargin = account.getIsolatedMargin();
		BigDecimal settledMargin;
		if (marginType == MarginType.CROSS_MARGIN) {
			IMarginService.CrossMarginPair pair = marginService.accountCrossMarginPair(accountId, tradeRecordList, symbolMarginExchangeRate);
			margin = pair.precheckMargin();
			settledMargin = pair.settledMargin();
		} else {
			isolatedMargin = marginService.accountIsolatedMargin(accountId, tradeRecordList, symbolMarginExchangeRate);
			settledMargin = isolatedMargin;
		}

		boolean sufficient = accountMoney.compareTo(margin.add(isolatedMargin)) >= 0;
		return new MarginPrecheckResult(sufficient, accountProfit, accountProfitLoaded, settledMargin);
	}

	/**
	 * 更新保证金
	 *
	 * @param accountId
	 * @param marginType
	 * @param tradeRecords
	 * @param symbolMarginExchangeRate 汇率
	 * @return
	 */
	@Override
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountId")
	public void updateMarginLock(Long accountId, MarginType marginType, List<TradeRecordsEntity> tradeRecords, String symbolMarginExchangeRate) {
		List<TradeRecordsEntity> tradeRecordList = new ArrayList<>(tradeRecords);    // 深拷贝
		// 查询账户信息
		String accountStr = cacheService.cacheAccount(accountId);
		AccountEntity account = JSON.parseObject(accountStr, AccountEntity.class);
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		AccountGroupEntity accountGroup = accountGroupService.getAccountGroup(account.getAccountGroupId());
		Assert.notNull(accountGroup, I18nUtil.language("validate.not_null", "accountGroup"));

		BigDecimal margin = account.getMargin();
		BigDecimal isolatedMargin = account.getIsolatedMargin();
		if (marginType == MarginType.CROSS_MARGIN) {
			// 全仓，加入新订单重新计算保证金
			margin = marginService.accountCrossMargin(accountId, tradeRecordList, symbolMarginExchangeRate);
		} else {
			// 逐仓，加入新订单重新计算保证金
			isolatedMargin = marginService.accountIsolatedMargin(accountId, tradeRecordList, symbolMarginExchangeRate);
		}

		//【计算未实现的盈利/亏损】
		BigDecimal accountMoney = account.getMoney();
		if (accountGroup.getUsableAdvanceCharge() == UsableAdvanceCharge.PROFIT_LOSS) {
			R<BigDecimal> accountProfitR = orderListenerClient.accountProfit(accountId);
			if (accountProfitR.isSuccess())
				accountMoney = accountMoney.add(accountProfitR.getData());
		}

		if (account.getMargin().compareTo(margin) < 0 || account.getIsolatedMargin().compareTo(isolatedMargin) < 0)
			Assert.isTrue(accountMoney.compareTo(margin.add(isolatedMargin)) >= 0, I18nUtil.language("core.margin_insufficient"));

		log.warn("【前】保证金变更：id：{}, margin: {}, isolatedMargin: {}", account.getId(), account.getMargin(), account.getIsolatedMargin());
		account.setMargin(margin);
		account.setIsolatedMargin(isolatedMargin);
		Assert.isTrue(super.saveOrUpdate(account), I18nUtil.language("core.margin_update_fail"));
		log.warn("【后】保证金变更：id：{}, margin: {}, isolatedMargin: {}", account.getId(), account.getMargin(), account.getIsolatedMargin());

		// websocket 交易账号同步, 清除缓存
		cacheService.clearAccount(accountId);
		IAccountService accountService = SpringUtil.getBean(IAccountService.class);
		accountService.accountWsSync(account);
	}

	/**
	 * 获取账户详情信息
	 *
	 * @param accountId
	 * @return
	 */
	@Override
	public AccountPageVO getAccountDetail(Long accountId) {
		AccountSearchVO accountSearch = new AccountSearchVO();
		accountSearch.setAccountId(accountId);
		List<AccountPageVO> accountPageList = baseMapper.selectAccountPage(null, accountSearch, null, null);
		if (accountPageList != null && accountPageList.size() > 0)
			return accountPageList.get(0);
		else
			return null;
	}

	/**
	 * 获取账户信息
	 *
	 * @param accountId
	 * @return
	 */
	@Override
	public AccountEntity getAccount(Long accountId) {
		String accountStr = cacheService.cacheAccount(accountId);
		AccountEntity account = JSON.parseObject(accountStr, AccountEntity.class);
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		return account;
	}

	/**
	 * 新增账户
	 *
	 * @param input 开户信息
	 * @return 交易账户
	 */
	@Override
	@Transactional(rollbackFor = Exception.class)
	public AccountEntity openAccount(AccountCreateVO input) {
		Integer userType = baseMapper.lockOpeningClient(input.getClientId(), AuthUtil.getTenantId());
		Assert.notNull(userType, I18nUtil.language("core.account_disable"));
		Assert.isTrue(openingGroups(input.getClientId()).stream().anyMatch(group -> group.getId().equals(input.getAccountGroupId())),
			I18nUtil.language("core.account_add"));
		return addAccount(input);
	}

	@Override
	public List<AccountGroupEntity> openingGroups(Long clientId) {
		return baseMapper.openingGroups(clientId, AuthUtil.getTenantId());
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public AccountEntity addAccount(AccountCreateVO accountCreate) {
		AccountGroupEntity accountGroup = accountGroupService.getOne(new QueryWrapper<AccountGroupEntity>()
			.eq("id", accountCreate.getAccountGroupId()).eq("is_deleted", 0).last("FOR SHARE"));
		Assert.isTrue(accountGroup != null && accountGroup.getStatus() == UsableStatus.ENABLE,
			I18nUtil.language("core.account_group_disable"));

		// 创建交易账号
		AccountEntity account = new AccountEntity();
		BeanUtils.copyProperties(accountCreate, account);
		account.setCurrencyUnit(accountGroup.getCurrencyUnit());
		account.setStatus(AccountStatus.ENABLE);
		account.setMoney(BigDecimal.ZERO);
		account.setMargin(BigDecimal.ZERO);
		account.setIsolatedMargin(BigDecimal.ZERO);
		// 生成交易账户ID
		AccountEntity accountById = null;
		Long id = null;
		do {
			Long randomId = (long) ThreadLocalRandom.current().nextInt(10000000, 99999999);
			id = Long.valueOf(accountGroup.getId() + "" + randomId);
			// 验证生成ID账号是否重复
			accountById = super.getById(id);
		} while (accountById != null);
		account.setId(id);
		Assert.isTrue(super.save(account), I18nUtil.language("return.save_fail"));
		log.info("新增交易账户：{}", account.getId());

		accountAutomation.apply(account, () -> accountGroup, null);
		// 是否有默认入金
		if (accountGroup.getDefaultDeposit() != null && accountGroup.getDefaultDeposit().signum() > 0) {
			IAccountService accountService = SpringUtil.getBean(IAccountService.class);
			accountService.accountChangeLock(account.getId(), MoneyRecordsType.GIFT, accountGroup.getDefaultDeposit(), "默认入金", "system", null);
		}
		return account;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountUpdate.id")
	public boolean updateManagedAccount(AccountUpdateVO accountUpdate, Long clientId) {
		AccountEntity current = lockOwnedAccount(accountUpdate.getId(), clientId);
		AccountStatus next = accountUpdate.getStatus();
		boolean permissions = next != null || accountUpdate.getIsTrade() != null;
		Assert.isTrue(!permissions || (next != AccountStatus.FOLLOW && current.getStatus() != AccountStatus.FOLLOW),
			I18nUtil.language("validate.no_data_permission"));
		Assert.isTrue(accountUpdate.getAccountGroupId() == null || current.getAccountGroupId().equals(accountUpdate.getAccountGroupId()),
			I18nUtil.language("validate.no_data_permission"));
		AccountEntity patch = new AccountEntity();
		patch.setId(current.getId());
		patch.setName(accountUpdate.getName());
		patch.setRemark(accountUpdate.getRemark());
		patch.setStatus(next);
		patch.setIsTrade(accountUpdate.getIsTrade());
		if (next == current.getStatus() && patch.getName() == null && patch.getRemark() == null && patch.getIsTrade() == null) {
			return false;
		}
		if (!updateById(patch)) return false;
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				cacheService.clearAccount(current.getId());
				SpringUtil.getBean(IAccountService.class).accountWsSync(getById(current.getId()));
				if (next != null && next != current.getStatus()) {
					sendMessageService.msgAccountStatus(current.getId(), clientId, next);
				}
			}
		});
		return true;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountId")
	public boolean closeManagedAccount(Long accountId, Long clientId) {
		AccountEntity account = lockOwnedAccount(accountId, clientId);
		Assert.isTrue(account.getStatus() == AccountStatus.DISABLED, "请先禁用交易账户");
		AccountGroupEntity group = accountGroupService.getById(account.getAccountGroupId());
		Assert.notNull(group, I18nUtil.language("core.account_group_disable"));
		Assert.isTrue(Boolean.TRUE.equals(group.getIsSimulate()) || account.getMoney().signum() == 0,
			"请先转出真实账户余额");
		Assert.isTrue(account.getMargin().signum() == 0 && account.getIsolatedMargin().signum() == 0
			&& !baseMapper.closureBlocked(accountId), "仍有持仓、挂单、占用保证金或待处理的出入金");
		AccountEntity patch = new AccountEntity();
		patch.setId(accountId);
		patch.setIsDeleted(true);
		patch.setIsTrade(false);
		Assert.isTrue(updateById(patch), I18nUtil.language("return.operation_fail"));
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				cacheService.clearAccount(accountId);
			}
		});
		return true;
	}

	private AccountEntity lockOwnedAccount(Long id, Long clientId) {
		AccountEntity current = baseMapper.lockManagedAccount(id, clientId, AuthUtil.getTenantId());
		Assert.notNull(current, I18nUtil.language("validate.no_data_permission"));
		return current;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#input.accountId")
	public BalanceAdjustment adjustBalance(HandRechargeVO input, Long clientId) {
		AccountEntity current = lockOwnedAccount(input.getAccountId(), clientId);
		Assert.isTrue(current.getStatus() == AccountStatus.ENABLE, I18nUtil.language("core.account_disable"));
		AccountGroupEntity group = accountGroupService.getById(current.getAccountGroupId());
		Assert.notNull(group, I18nUtil.language("core.account_group_disable"));
		Assert.notNull(group.getIsSimulate(), I18nUtil.language("core.account_group_disable"));
		int scale = group.getCurrencyDecimal() == null ? 2 : group.getCurrencyDecimal();
		BigDecimal money = input.getMoney().stripTrailingZeros();
		Assert.isTrue(money.scale() <= Math.min(scale, 8) && money.precision() - money.scale() <= 16,
			I18nUtil.language("return.operation_fail"));
		MoneyRecordsType type = group.getIsSimulate() ? MoneyRecordsType.BALANCE : input.getType();
		String orderNo = type == MoneyRecordsType.DEPOSIT ? "manual:" + IdWorker.getIdStr() : null;
		moneyChange(current, type, input.getMoney(), input.getRemark(), AuthUtil.getUserAccount(), orderNo);
		return new BalanceAdjustment(type, orderNo);
	}

	/**
	 * 更新账户
	 *
	 * @param accountUpdate
	 * @return
	 */
	@Override
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountUpdate.id")
	public Boolean accountUpdateLock(AccountUpdateVO accountUpdate) {
		AccountEntity accountNew = new AccountEntity();
		BeanUtils.copyProperties(accountUpdate, accountNew);
		boolean update = super.updateById(accountNew);
		if (update) {
			// websocket 交易账号同步, 清除缓存
			cacheService.clearAccount(accountNew.getId());
			AccountEntity accountEntity = super.getById(accountNew.getId());
			IAccountService accountService = SpringUtil.getBean(IAccountService.class);
			accountService.accountWsSync(accountEntity);
		}
		return update;
	}

	/**
	 * 账户金额变更
	 *
	 * @param accountId
	 * @param moneyRecordsType
	 * @param money
	 * @param remark
	 * @param operationUser
	 * @return
	 */
	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountId")
	public AccountEntity accountChangeLock(Long accountId, MoneyRecordsType moneyRecordsType, BigDecimal money, String remark, String operationUser, String orderNo) {
		return moneyChange(accountId, moneyRecordsType, money, remark, operationUser, orderNo);
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT, type = LockType.FAIR, param = "#accountId")
	public AccountEntity rechargeSimulateLock(Long accountId, BigDecimal money, String remark, String operationUser) {
		Assert.isTrue(money != null && money.signum() > 0, I18nUtil.language("return.operation_fail"));
		QueryWrapper<MoneyRecordsEntity> queryWrapper = new QueryWrapper<>();
		queryWrapper.eq("type", MoneyRecordsType.DEPOSIT_SIMULATE.getCode());
		queryWrapper.eq("account_id", accountId);
		queryWrapper.between("create_time", LocalDate.now().atStartOfDay(), LocalDateTime.now());
		long count = moneyRecordsService.count(queryWrapper);
		Assert.isTrue(count == 0, I18nUtil.language("core.simulated_deposit_today"));
		return moneyChange(accountId, MoneyRecordsType.DEPOSIT_SIMULATE, money, remark, operationUser, null);
	}

	/**
	 * 账户统计
	 *
	 * @param accountId
	 * @param clientId
	 * @return
	 */
	@Override
	public List<AccountCountVO> accountCount(Long accountId, Long clientId) {
		return baseMapper.accountCount(accountId, clientId);
	}

	/**
	 * 资金变更
	 *
	 * @param accountId
	 * @param moneyRecordsType
	 * @param money
	 * @param remark
	 * @param operationUser
	 * @return
	 */
	private AccountEntity moneyChange(Long accountId, MoneyRecordsType moneyRecordsType, BigDecimal money, String remark, String operationUser, String orderNo) {
		AccountEntity account = super.getOne(new QueryWrapper<AccountEntity>().eq("id", accountId).last("FOR UPDATE"));
		Assert.notNull(account, "交易账户不存在");
		if (moneyRecordsType == MoneyRecordsType.TRANSFER || moneyRecordsType == MoneyRecordsType.DEPOSIT_SIMULATE) {
			Assert.isTrue(account.getStatus() != AccountStatus.DISABLED && !Boolean.TRUE.equals(account.getIsDeleted()),
				I18nUtil.language("core.account_disable"));
		}
		return moneyChange(account, moneyRecordsType, money, remark, operationUser, orderNo);
	}

	private AccountEntity moneyChange(AccountEntity account, MoneyRecordsType moneyRecordsType, BigDecimal money,
	                                 String remark, String operationUser, String orderNo) {
		Long accountId = account.getId();
		// 金额为负数，资金变更类型为：结余、划转、提现、跟单分润、活动扣减，判断余额是否充足
		if (money.compareTo(BigDecimal.ZERO) < 0 &&
			(moneyRecordsType == MoneyRecordsType.TRANSFER || moneyRecordsType == MoneyRecordsType.BALANCE
				|| moneyRecordsType == MoneyRecordsType.WITHDRAWAL || moneyRecordsType == MoneyRecordsType.FOLLOW_PROFIT
				|| moneyRecordsType == MoneyRecordsType.ACTIVITY)) {
			BigDecimal extractMoney = account.getMoney().subtract(account.getMargin()).subtract(account.getIsolatedMargin());
			/** 获取盈亏
			 * 正盈亏：可提取金额 = 账户余额 - 全仓保证金 - 逐仓保证金；
			 * 负盈亏：可提取金额 = 账户余额 - 全仓保证金 - 逐仓保证金 + 盈亏；*/
			R<BigDecimal> accountProfitR = orderListenerClient.accountProfit(accountId);
			if (moneyRecordsType == MoneyRecordsType.WITHDRAWAL || moneyRecordsType == MoneyRecordsType.BALANCE
				|| moneyRecordsType == MoneyRecordsType.TRANSFER) {
				Assert.isTrue(accountProfitR != null && accountProfitR.isSuccess() && accountProfitR.getData() != null,
					I18nUtil.language("return.operation_fail"));
			}
			if (accountProfitR != null && accountProfitR.isSuccess() && accountProfitR.getData() != null && accountProfitR.getData().compareTo(BigDecimal.ZERO) < 0)
				extractMoney = extractMoney.add(accountProfitR.getData());
			Assert.isTrue(extractMoney.compareTo(money.negate()) >= 0, I18nUtil.language("core.money_insufficient"));
		}

		// 变更前金额记录
		MoneyRecordsEntity moneyRecords = new MoneyRecordsEntity();
		moneyRecords.setOldBalance(account.getMoney());
		// 余额变更
		account.setMoney(account.getMoney().add(money));
		Assert.isTrue(super.saveOrUpdate(account), I18nUtil.language("core.money_update_fail"));
		// 记录变更日志
		moneyRecords.setAccountId(account.getId());
		moneyRecords.setMoney(money);
		moneyRecords.setNewBalance(account.getMoney());
		moneyRecords.setAccountId(account.getId());
		moneyRecords.setUserId(account.getClientId());
		moneyRecords.setType(moneyRecordsType);
		moneyRecords.setOrderNo(orderNo);
		moneyRecords.setOperationUser(operationUser);
		moneyRecords.setRemark(remark);
		moneyRecords.setCreateTime(new Date());
		Assert.isTrue(moneyRecordsService.save(moneyRecords), I18nUtil.language("return.save_fail"));
		log.info("【{}】余额变更记录：{}", moneyRecordsType.getName(), moneyRecords.getId());
		if (moneyRecordsType == MoneyRecordsType.PROFIT) {
			// 强平后补偿负结余 开关控制
			// 金额为负数，归0处理，如果还有其他订单未平仓，需要加上其他订单保证金
			BigDecimal moneyZero = BigDecimal.ZERO;
			//moneyZero = BigDecimal.ZERO.add(account.getMargin()).add(account.getIsolatedMargin());
			if (account.getMoney().compareTo(moneyZero) < 0) {
				// 盈亏扣除金额为负，但是还有其他持仓单的情况下，不补偿负结余
				long bagOrderSize = redisService.getBagOrderSize(accountId);
				log.info("负余额账户剩余订单数：{}", bagOrderSize);
				if (bagOrderSize == 0) {
					// 查询账户组强平后补偿负结余
					AccountGroupEntity accountGroup = accountGroupService.getAccountGroup(account.getAccountGroupId());
					Assert.notNull(accountGroup, I18nUtil.language("validate.not_null", "accountGroup"));
					// 判断强平后补偿负结余是否开启
					if (accountGroup.getEnableQphbcfjy()) {
						// 归零前金额记录
						MoneyRecordsEntity moneyRecordsZero = new MoneyRecordsEntity();
						moneyRecordsZero.setOldBalance(account.getMoney());
						// 归零, 需要加上其他订单保证金
						account.setMoney(moneyZero);
						Assert.isTrue(super.saveOrUpdate(account), I18nUtil.language("core.money_update_fail"));
						// 记录归零变更日志
						moneyRecordsZero.setMoney(moneyRecordsZero.getOldBalance().negate());
						moneyRecordsZero.setNewBalance(account.getMoney());
						moneyRecordsZero.setAccountId(account.getId());
						moneyRecordsZero.setUserId(account.getClientId());
						moneyRecordsZero.setType(MoneyRecordsType.ZERO);
						moneyRecordsZero.setOperationUser(operationUser);
						moneyRecordsZero.setRemark("归零");
						moneyRecordsZero.setCreateTime(new Date());
						Assert.isTrue(moneyRecordsService.save(moneyRecordsZero), I18nUtil.language("return.save_fail"));
						log.info("已记录负余额补偿");
					}
				}
			}
		}
		if (account.getMoney().compareTo(moneyRecords.getOldBalance()) != 0) {
			accountAutomation.apply(account, () -> accountGroupService.getAccountGroup(account.getAccountGroupId()), moneyRecordsType);
		}
		// 账号金额变更发送消息
		//sendMessageService.msgAccountMoneyChange(account, moneyRecordsType.getName());

		// websocket 交易账号同步，清除缓存
		cacheService.clearAccount(accountId);
		IAccountService accountService = SpringUtil.getBean(IAccountService.class);
		accountService.accountWsSync(account);
		return account;
	}

	/**
	 * 自定义分页
	 *
	 * @param page
	 * @param accountSearch
	 * @return
	 */
	@Override
	public IPage<AccountPageVO> selectAccountPage(IPage<AccountPageVO> page, AccountSearchVO accountSearch) {
		String tenantId = AuthUtil.getTenantId();
		String roles = AuthUtil.getUserRole();
		Long operator = AuthUtil.getUserId();
		Assert.isTrue(operator != null && operator > 0 && roles != null && !roles.isBlank() && tenantId != null && !tenantId.isBlank(),
			I18nUtil.language("validate.no_data_permission"));
		List<String> assigned = Arrays.asList(roles.split(","));
		if (assigned.contains("client")) {
			Assert.isTrue(accountSearch.getClientId() == null || operator.equals(accountSearch.getClientId()),
				I18nUtil.language("validate.no_data_permission"));
			accountSearch.setClientId(operator);
		}
		return page.setRecords(baseMapper.selectAccountPage(page, accountSearch,
			assigned.contains("ordinary") ? operator : null, tenantId));
	}

	/**
	 * 获取账户交易品种信息
	 *
	 * @param accountId
	 * @param symbol
	 * @param symbolPath
	 * @param classify
	 * @return
	 */
	@Override
	public List<SymbolsPageVO> accountTradeSymbolList(Long accountId, String symbol, String symbolPath, String classify) {
		Long accountGroupId = null;
		if (accountId != null) {
			AccountEntity account = getAccount(accountId);
			Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
			accountGroupId = account.getAccountGroupId();
		}
		List<SymbolsPageVO> tradeSymbolList = baseMapper.accountTradeSymbolList(accountGroupId, symbol, symbolPath, classify);
		for (SymbolsPageVO symbolPage : tradeSymbolList) {
			SymbolConfEntity defaultConf = symbolPage.getSymbolConfId() != null ? symbolConfService.getById(symbolPage.getSymbolConfId()) : null;
			if (symbolPage.getSymbolConf() != null) {
				if (defaultConf != null) {
					BeanUtil.copyNonNull(symbolPage.getSymbolConf(), defaultConf);
					symbolPage.setSymbolConf(defaultConf);
				} else {
					symbolPage.setSymbolConf(symbolPage.getSymbolConf());
				}
			} else {
				symbolPage.setSymbolConf(defaultConf);
			}
		}
		return tradeSymbolList;
	}

	/**
	 * 资金划转
	 *
	 * @param accountMoneyTransfer
	 * @return
	 */
	@Override
	@Transactional(rollbackFor = Exception.class)
	public Boolean moneyTransfer(AccountMoneyTransferVO accountMoneyTransfer) {
		Long fromId = accountMoneyTransfer.getFromAccountId();
		Long toId = accountMoneyTransfer.getToAccountId();
		Assert.notNull(fromId, I18nUtil.language("param.not_null"));
		Assert.notNull(toId, I18nUtil.language("param.not_null"));
		Assert.isTrue(!fromId.equals(toId), I18nUtil.language("core.in_out_account_cannot_identical"));
		Assert.isTrue(accountMoneyTransfer.getMoney() != null && accountMoneyTransfer.getMoney().signum() > 0,
			I18nUtil.language("return.operation_fail"));

		Long firstId = Math.min(fromId, toId);
		Long secondId = Math.max(fromId, toId);
		if (redisLockClient != null) {
			String firstKey = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT + ":" + firstId;
			String secondKey = RedisLockConstant.LOCK_CORE_TRADE_ACCOUNT + ":" + secondId;
			return redisLockClient.lockFair(firstKey, 30, 100,
				() -> redisLockClient.lockFair(secondKey, 30, 100,
					() -> executeOrderedTransfer(accountMoneyTransfer, fromId, toId, firstId, secondId)));
		}
		return executeOrderedTransfer(accountMoneyTransfer, fromId, toId, firstId, secondId);
	}

	private Boolean executeOrderedTransfer(AccountMoneyTransferVO accountMoneyTransfer, Long fromId, Long toId, Long firstId, Long secondId) {
		AccountEntity firstAccount = super.getOne(new QueryWrapper<AccountEntity>().eq("id", firstId).last("FOR UPDATE"));
		AccountEntity secondAccount = super.getOne(new QueryWrapper<AccountEntity>().eq("id", secondId).last("FOR UPDATE"));
		AccountEntity fromAccount = fromId.equals(firstId) ? firstAccount : secondAccount;
		AccountEntity toAccount = toId.equals(firstId) ? firstAccount : secondAccount;
		Assert.notNull(fromAccount, "交易账户不存在");
		Assert.notNull(toAccount, "交易账户不存在");
		Assert.isTrue(fromAccount.getStatus() != AccountStatus.DISABLED && !Boolean.TRUE.equals(fromAccount.getIsDeleted()),
			I18nUtil.language("core.account_disable"));
		Assert.isTrue(toAccount.getStatus() != AccountStatus.DISABLED && !Boolean.TRUE.equals(toAccount.getIsDeleted()),
			I18nUtil.language("core.account_disable"));
		String fromCurrency = fromAccount.getCurrencyUnit() == null || fromAccount.getCurrencyUnit().isBlank() ? "USD" : fromAccount.getCurrencyUnit().trim();
		String toCurrency = toAccount.getCurrencyUnit() == null || toAccount.getCurrencyUnit().isBlank() ? "USD" : toAccount.getCurrencyUnit().trim();
		Assert.isTrue(fromCurrency.equalsIgnoreCase(toCurrency), I18nUtil.language("return.operation_fail"));

		String operator = AuthUtil.getUserAccount();
		String payload = JSON.toJSONString(accountMoneyTransfer);
		fromAccount = moneyChange(fromAccount, MoneyRecordsType.TRANSFER, accountMoneyTransfer.getMoney().negate(), payload, operator, null);
		log.info("【资金划转】扣除from交易账户: {}, {}", JSON.toJSONString(fromAccount), accountMoneyTransfer.getMoney().negate());
		toAccount = moneyChange(toAccount, MoneyRecordsType.TRANSFER, accountMoneyTransfer.getMoney(), payload, operator, null);
		log.info("【资金划转】加入to交易账户: {}, {}", JSON.toJSONString(toAccount), accountMoneyTransfer.getMoney());
		Assert.isTrue(fromAccount != null && toAccount != null, I18nUtil.language("core_account_money_transfer_fail"));

		AccountEntity finalFrom = fromAccount;
		AccountEntity finalTo = toAccount;
		Runnable postCommit = () -> {
			cacheService.clearAccount(toId);
			cacheService.clearAccount(fromId);
			IAccountService self = SpringUtil.getBean(IAccountService.class);
			if (self != null) {
				self.accountWsSync(finalFrom);
				self.accountWsSync(finalTo);
			}
		};
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					postCommit.run();
				}
			});
		} else {
			postCommit.run();
		}
		return true;
	}

	/**
	 * 交易账户变更同步
	 *
	 * @param accountId
	 */
	@Async
	@Override
	public void accountWsSync(Long accountId) {
		AccountEntity account = getAccount(accountId);
		accountWsSync(account);
	}

	/**
	 * 交易账户变更同步
	 *
	 * @param account
	 */
	@Async
	@Override
	public void accountWsSync(AccountEntity account) {
		WsAccountSyncVO wsAccountSync = new WsAccountSyncVO();
		wsAccountSync.setAccountId(account.getId());
		wsAccountSync.setType(WsOrderSyncType.ACCOUNT);
		// 查询交易账号信息
		wsAccountSync.setAccount(account);
		// 发送同步MQTT
		wsInfoSyncService.sendSyncMQTT(wsAccountSync);
	}

	/**
	 * 账户总交易量（限价+持仓）
	 *
	 * @param accountId
	 * @param symbol
	 */
	@Override
	public BigDecimal totalTradeValue(Long accountId, String symbol) {
		return baseMapper.totalTradeValue(accountId, symbol);
	}

	/**
	 * 跟单分润
	 *
	 * @param followProfitVO
	 * @return
	 */
	@Override
	@Transactional
	public Boolean followProfit(SocialProfitVO followProfitVO) {
		IAccountService accountService = SpringUtil.getBean(IAccountService.class);
		// 扣除跟单交易账户
		AccountEntity followAccount = accountService.accountChangeLock(followProfitVO.getFollowAccountId(), MoneyRecordsType.FOLLOW_PROFIT,
			followProfitVO.getProfitMoney().negate(), followProfitVO.getRemark(), "system", null);
		// 加入带单交易账户
		AccountEntity leadAccount = accountService.accountChangeLock(followProfitVO.getLeadAccountId(), MoneyRecordsType.FOLLOW_PROFIT,
			followProfitVO.getProfitMoney(), followProfitVO.getRemark(), "system", null);
		Assert.isTrue(followAccount != null && leadAccount != null, I18nUtil.language("core.follow_profit_fail"));

		// 清除账户缓存
		cacheService.clearAccount(followProfitVO.getFollowAccountId());
		cacheService.clearAccount(followProfitVO.getLeadAccountId());

		// websocket 交易账号同步
		accountService.accountWsSync(followAccount);
		accountService.accountWsSync(leadAccount);
		return true;
	}

	@Override
	public void sendMessage(HandRechargeVO handRechargeVO, String orderNo) {
		AccountEntity account = getAccount(handRechargeVO.getAccountId());
		String language = (String) redisTemplate.opsForValue().get(CacheKeys.USER_LANGUAGE_KEY + account.getClientId());
		language = (language == null || language.trim().isEmpty()) ? "zh-TW" : language;
		User user = userClient.userInfoById(account.getClientId()).getData();
		JSONObject jsonParam = new JSONObject();
		jsonParam.put("userUid", user.getAccount());
		jsonParam.put("money", handRechargeVO.getMoney());
		jsonParam.put("status", I18nUtil.languageStr("crm.audit.kyc.status.suc", language));
		// 发送通知
		sendNotifications(account.getClientId(), handRechargeVO.getType(), jsonParam, user.getEmail());
		//发送活动通知
		DepositParamVO depositParamVO=new DepositParamVO();
		depositParamVO.setOrderNo(orderNo);
		depositParamVO.setUserId(account.getClientId());
		depositParamVO.setBaseReceiptAmount(handRechargeVO.getMoney());
		depositParamVO.setTradeAccountId(handRechargeVO.getAccountId());
		if(handRechargeVO.getType().equals(MoneyRecordsType.DEPOSIT)){
			rabbitTemplate.convertAndSend(RabbitMqConstant.FIRST_DEPOSIT_ACTIVITY_QUEUE, com.alibaba.fastjson.JSON.toJSONString(depositParamVO));
		}
	}

	@Async
	private void sendNotifications(Long clientId, MoneyRecordsType type, JSONObject jsonParam, String email) {
		String messageType = type.equals(MoneyRecordsType.DEPOSIT) ? MessagePushEnum.DEPOSIT.getCode() : MessagePushEnum.WITHDRAWAL.getCode();
		// 发送消息
		TemplateMessageVO templateMessage = new TemplateMessageVO(clientId, messageType, jsonParam.toJSONString());
		rabbitTemplate.convertAndSend(RabbitMqConstant.MESSAGE_SEND_TEMPLATE_QUEUE, com.alibaba.fastjson.JSON.toJSONString(templateMessage));
		// 发送邮件
		if (!StringUtils.isEmpty(email) && smsOpen) {
			TemplateEmailVO templateEmail = new TemplateEmailVO(email, messageType, jsonParam.toJSONString(), null);
			rabbitTemplate.convertAndSend(RabbitMqConstant.EMAIL_SEND_EMAIL_QUEUE, com.alibaba.fastjson.JSON.toJSONString(templateEmail));
		}
	}

}
