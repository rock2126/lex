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
package org.trade.core.api;

import com.alibaba.fastjson.JSONObject;
import com.alibaba.fastjson2.JSON;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.jsonwebtoken.lang.Assert;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import lombok.AllArgsConstructor;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.log.annotation.ApiLog;
import org.springblade.core.mp.support.Condition;
import org.springblade.core.mp.support.Query;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springframework.beans.BeanUtils;
import org.springframework.web.bind.annotation.*;
import org.springblade.common.constant.RedisKey;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.entity.MoneyRecordsEntity;
import org.trade.core.enums.AccountFundTransfer;
import org.trade.core.enums.AccountStatus;
import org.trade.core.enums.MoneyRecordsType;
import org.trade.core.service.IAccountGroupService;
import org.trade.core.service.IAccountService;
import org.trade.core.serviceUtils.ICacheService;
import org.trade.core.serviceUtils.ICommonService;
import org.trade.core.service.IMoneyRecordsService;
import org.trade.core.serviceUtils.ISendMessageService;
import org.trade.core.vo.*;
import org.trade.core.vo.detail.AccountCountVO;
import org.trade.core.vo.page.AccountPageVO;
import org.trade.core.vo.page.SymbolsPageVO;
import org.trade.core.vo.save.*;
import org.trade.core.vo.save.HandRechargeVO;
import org.trade.core.vo.search.AccountSearchVO;
import org.trade.core.vo.search.AccountTradeSymbolListSearchVO;
import org.trade.core.vo.search.MoneyRecordsSearchVO;
import org.trade.core.wrapper.MoneyRecordsWrapper;
import org.trade.listener.feign.IOrderListenerClient;
import org.trade.market.vo.SymbolNewTickerVO;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;

/**
 * 交易账户 控制器
 *
 * @author trade
 * @since 2024-04-24
 */
@RestController
@AllArgsConstructor
@RequestMapping("coreApi/account")
@Tag(name = "交易账户接口")
public class AccountApiController extends BladeController {

	private final BladeRedis bladeRedis;
	private final ICacheService cacheService;
	private final IAccountService accountService;
	private final IAccountGroupService accountGroupService;
	private final IMoneyRecordsService moneyRecordsService;
	private final ICommonService commonService;
	private final ISendMessageService sendMessageService;
	private final IOrderListenerClient orderListenerClient;

	/**
	 * 交易账户 详情
	 */
	@GetMapping("/detail")
	@ApiOperationSupport(order = 10)
	@PreAuth("hasPermission('core:account:detail')")
	@Operation(summary = "交易账户-详情", description = "传入id")
	public R<AccountPageVO> detail(@Parameter(description = "主键id", required = true) @NotNull(message = "{param.not_null}") @RequestParam Long id) {
		var query = new AccountSearchVO();
		query.setAccountId(id);
		query.setNewestFirst(true);
		var rows = accountService.selectAccountPage(new Page<>(1, 1, false), query).getRecords();
		Assert.isTrue(!rows.isEmpty(), I18nUtil.language("validate.not_null", "accountDetail"));
		AccountPageVO accountDetail = rows.get(0);
		Assert.isTrue(commonService.operateClientAuth(accountDetail.getClientId()), I18nUtil.language("validate.no_data_permission"));
		AccountGroupEntity accountGroup = accountGroupService.getAccountGroup(accountDetail.getAccountGroupId());
		Assert.notNull(accountGroup, I18nUtil.language("validate.not_null", "accountGroup"));
		accountDetail.setEnableQphbcfjy(accountGroup.getEnableQphbcfjy());
		accountDetail.setUserPhone(null);
		accountDetail.setUserEmail(null);
		return R.data(accountDetail);
	}

	/**
	 * 交易账户 分页
	 */
	@GetMapping("/list")
	@ApiOperationSupport(order = 20)
	@PreAuth("hasPermission('core:account:list')")
	@Operation(summary = "交易账户-分页", description = "传入account")
	public R<IPage<AccountPageVO>> list(AccountSearchVO accountSearch, Query query) {
		IPage<AccountPageVO> pages = accountService.selectAccountPage(Condition.getPage(query), accountSearch);
		return R.data(pages);
	}

	public record OpeningGroup(String id, String groupName, boolean isSimulate, String currencyUnit) {}

	@GetMapping("/openingGroups")
	@PreAuth("hasPermission('core:account:save')")
	@ApiOperationSupport(order = 25)
	@Operation(summary = "查询客户可用开户组")
	public R<List<OpeningGroup>> openingGroups(@RequestParam Long clientId) {
		Assert.isTrue(commonService.operateClientAuth(clientId), I18nUtil.language("validate.no_data_permission"));
		return R.data(accountService.openingGroups(clientId).stream().map(group ->
			new OpeningGroup(group.getId().toString(), group.getGroupName(), Boolean.TRUE.equals(group.getIsSimulate()), group.getCurrencyUnit())).toList());
	}

	/**
	 * 交易账户 新增
	 */
	@ApiLog(value = "交易账户-新增")
	@PostMapping("/save")
	@ApiOperationSupport(order = 30)
	@PreAuth("hasPermission('core:account:save')")
	@Operation(summary = "交易账户-新增", description = "传入account")
	public R<String> save(@Valid @RequestBody AccountCreateVO accountCreate) {
		Assert.isTrue(commonService.operateClientAuth(accountCreate.getClientId()), I18nUtil.language("validate.no_data_permission"));
		Assert.notNull(accountCreate.getAccountGroupId(), I18nUtil.language("param.not_null"));
		Assert.hasText(accountCreate.getName(), I18nUtil.language("param.not_null"));
		accountCreate.setName(accountCreate.getName().strip());
		return R.data(accountService.openAccount(accountCreate).getId().toString());
	}

	/**
	 * 交易账户 修改
	 */
	@ApiLog(value = "交易账户-修改")
	@PostMapping("/update")
	@ApiOperationSupport(order = 40)
	@PreAuth("hasPermission('core:account:update')")
	@Operation(summary = "交易账户-修改", description = "传入account")
	public R update(@Valid @RequestBody AccountUpdateVO accountUpdate) {
		AccountEntity accountVerify = accountService.getById(accountUpdate.getId());
		Assert.notNull(accountVerify, I18nUtil.language("validate.not_null", "account"));
		Assert.isTrue(commonService.operateClientAuth(accountVerify.getClientId()), I18nUtil.language("validate.no_data_permission"));
		if (Arrays.asList(AuthUtil.getUserRole().split(",")).contains("client")) {
			Assert.isTrue(accountUpdate.getStatus() == null && accountUpdate.getIsTrade() == null
				&& accountUpdate.getRemark() == null, I18nUtil.language("validate.no_data_permission"));
		}
		if (accountUpdate.getName() != null) {
			Assert.hasText(accountUpdate.getName(), I18nUtil.language("param.not_null"));
			accountUpdate.setName(accountUpdate.getName().strip());
		}
		Assert.isTrue(accountUpdate.getName() != null || accountUpdate.getRemark() != null ||
			accountUpdate.getIsTrade() != null || accountUpdate.getStatus() != null, I18nUtil.language("param.not_null"));
		return R.status(accountService.updateManagedAccount(accountUpdate, accountVerify.getClientId()));
	}

	/**
	 * 交易账户 删除
	 */
	@ApiLog(value = "交易账户-删除")
	@PostMapping("/remove")
	@ApiOperationSupport(order = 50)
	@PreAuth("hasPermission('core:account:remove')")
	@Operation(summary = "交易账户-删除", description = "传入id")
	public R remove(@Parameter(description = "主键ID", required = true) @NotNull(message = "{param.not_null}") @RequestParam String id) {
		AccountEntity accountVerify = accountService.getById(id);
		Assert.notNull(accountVerify, I18nUtil.language("validate.not_null", "account"));
		Assert.isTrue(commonService.operateClientAuth(accountVerify.getClientId()), I18nUtil.language("validate.no_data_permission"));

		return R.status(accountService.closeManagedAccount(accountVerify.getId(), accountVerify.getClientId()));
	}

	/**
	 * 交易账户 充值
	 */
	@ApiLog(value = "交易账户-充值")
	@PostMapping("/recharge")
	@ApiOperationSupport(order = 60)
	@PreAuth("hasPermission('core:account:recharge')")
	@Operation(summary = "交易账户-充值", description = "传入id")
	public R recharge(@Valid @RequestBody HandRechargeVO handRechargeVO) {
		AccountEntity account = accountService.getAccount(handRechargeVO.getAccountId());
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		Assert.isTrue(commonService.operateClientAuth(account.getClientId()), I18nUtil.language("validate.no_data_permission"));
		Assert.isTrue(account.getStatus() == AccountStatus.ENABLE, I18nUtil.language("core.account_disable"));
		Assert.isTrue(!Arrays.asList(AuthUtil.getUserRole().split(",")).contains("client"), I18nUtil.language("validate.no_data_permission"));
		Assert.hasText(handRechargeVO.getRemark(), I18nUtil.language("param.not_null"));
		int sign = handRechargeVO.getMoney().signum();
		Assert.isTrue((handRechargeVO.getType() == MoneyRecordsType.DEPOSIT && sign > 0)
			|| (handRechargeVO.getType() == MoneyRecordsType.WITHDRAWAL && sign < 0), I18nUtil.language("return.operation_fail"));
		var adjustment = accountService.adjustBalance(handRechargeVO, account.getClientId());
		if (adjustment.type() == MoneyRecordsType.DEPOSIT || adjustment.type() == MoneyRecordsType.WITHDRAWAL) {
			accountService.sendMessage(handRechargeVO, adjustment.orderNo());
		}
		return R.status(true);
	}

	/**
	 * 交易账户 模拟入金
	 */
	@ApiLog(value = "交易账户-模拟入金")
	@PostMapping("/rechargeSimulate")
	@ApiOperationSupport(order = 61)
	@PreAuth("hasPermission('core:account:rechargeSimulate')")
	@Operation(summary = "交易账户-模拟入金", description = "传入id")
	public R rechargeSimulate(@Valid @RequestBody HandRechargeVO handRechargeVO) {
		Assert.isTrue(handRechargeVO.getType() == MoneyRecordsType.DEPOSIT_SIMULATE, I18nUtil.language("core.only_simulation_recharge"));
		Assert.isTrue(handRechargeVO.getMoney() != null && handRechargeVO.getMoney().signum() > 0, I18nUtil.language("return.operation_fail"));

		AccountEntity account = accountService.getById(handRechargeVO.getAccountId());
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		AccountGroupEntity accountGroup = accountGroupService.getById(account.getAccountGroupId());
		Assert.notNull(accountGroup, I18nUtil.language("validate.not_null", "accountGroup"));
		Assert.isTrue(Boolean.TRUE.equals(accountGroup.getIsSimulate()), I18nUtil.language("core.no_simulation_account"));
		Assert.isTrue(account.getClientId().equals(AuthUtil.getUserId()), I18nUtil.language("validate.no_data_permission"));
		AccountEntity accountEntity = accountService.rechargeSimulateLock(handRechargeVO.getAccountId(), handRechargeVO.getMoney(), handRechargeVO.getRemark(), AuthUtil.getUserAccount());

		return R.status(accountEntity != null);
	}

	/**
	 * 交易账户 统计
	 */
	@GetMapping("/count")
	@ApiOperationSupport(order = 70)
	@PreAuth("hasPermission('core:account:count')")
	@Operation(summary = "交易账户-统计", description = "传入id")
	public R<List<AccountCountVO>> count(@Parameter(description = "主键id", required = true) @NotNull(message = "{param.not_null}") @RequestParam Long accountId) {
		AccountEntity account = accountService.getAccount(accountId);
		Assert.notNull(account, I18nUtil.language("validate.not_null", "account"));
		Assert.isTrue(commonService.operateClientAuth(account.getClientId()), I18nUtil.language("validate.no_data_permission"));
		List<AccountCountVO> accountCountList = accountService.accountCount(accountId, null);
		return R.data(accountCountList);
	}

	/**
	 * 交易账户 品种及配置List
	 */
	@GetMapping("/tradeSymbolList")
	@ApiOperationSupport(order = 80)
	@PreAuth("hasPermission('core:account:tradeSymbolList')")
	@Operation(summary = "交易账户-品种及配置List", description = "传入")
	public R<List<SymbolsPageVO>> tradeSymbolList(@Valid AccountTradeSymbolListSearchVO accountTradeSymbolListSearch) {
		if (accountTradeSymbolListSearch.getAccountId() != null) {
			Assert.isTrue(Boolean.TRUE.equals(commonService.operateAccountAuth(accountTradeSymbolListSearch.getAccountId())),
				I18nUtil.language("validate.no_data_permission"));
		}
		List<SymbolsPageVO> symbolsPage = accountService.accountTradeSymbolList(accountTradeSymbolListSearch.getAccountId(), accountTradeSymbolListSearch.getSymbol(),
			accountTradeSymbolListSearch.getSymbolPath(), accountTradeSymbolListSearch.getClassify());
		for (SymbolsPageVO symbolPage : symbolsPage) {
			// 最新Ticker【高开低收】
			SymbolNewTickerVO symbolNewTickerVO = (SymbolNewTickerVO) bladeRedis.getHashOps().get(RedisKey.MARKET_NEW_TICKER, symbolPage.getSymbol());
			symbolPage.setSymbolNewTicker(symbolNewTickerVO);
			// 最新行情
			String spreadPriceInfo = (String) bladeRedis.getHashOps().get(RedisKey.MARKET_SPREAD_PRICE, symbolPage.getSymbol() + "-" + symbolPage.getAccountGroupId());
			if (spreadPriceInfo != null && JSONObject.isValidObject(spreadPriceInfo)) {
				JSONObject spreadPriceJson = JSONObject.parseObject(spreadPriceInfo);
				symbolPage.setSymbolNewPrice(spreadPriceJson.getJSONObject("priceData"));
			}
		}
		// 券商回补的收盘双边价仅用于行情展示。按账户组批量读取，与可交易报价分开。
		if (!symbolsPage.isEmpty()) {
			List<String> fields = symbolsPage.stream().map(s -> s.getSymbol() + "-" + s.getAccountGroupId()).toList();
			List<String> closingQuotes = bladeRedis.getStringRedisTemplate().<String, String>opsForHash()
				.multiGet("market:display:closing-quotes", fields);
			for (int i = 0; i < fields.size(); i++) {
				String quote = closingQuotes.get(i);
				if (quote != null && JSONObject.isValidObject(quote)) {
					symbolsPage.get(i).setSymbolClosingQuote(JSONObject.parseObject(quote));
				}
			}
		}
		return R.data(symbolsPage);
	}

	/**
	 * 交易账户 资金划转
	 */
	@ApiLog(value = "交易账户-资金划转")
	@PostMapping("/transfer")
	@ApiOperationSupport(order = 90)
	@PreAuth("hasPermission('core:account:transfer')")
	@Operation(summary = "交易账户-资金划转", description = "传入id")
	public R transfer(@Valid @RequestBody AccountMoneyTransferVO accountMoneyTransferVO) {
		Assert.isTrue(accountMoneyTransferVO.getMoney().signum() > 0, I18nUtil.language("return.operation_fail"));
		Assert.isTrue(!accountMoneyTransferVO.getToAccountId().equals(accountMoneyTransferVO.getFromAccountId()), I18nUtil.language("core.in_out_account_cannot_identical"));
		// 查询交易账户
		AccountPageVO fromAccountDetail = accountService.getAccountDetail(accountMoneyTransferVO.getFromAccountId());
		Assert.notNull(fromAccountDetail, I18nUtil.language("validate.not_null", "fromAccountDetail"));
		Assert.isTrue(fromAccountDetail.getFundTransfer() == AccountFundTransfer.ALLOWABLE, I18nUtil.language("core.out_account_not_allowed_transfer"));
		Assert.isTrue(!fromAccountDetail.getIsSimulate(), I18nUtil.language("core.simulation_account_not_transfer"));

		AccountPageVO toAccountDetail = accountService.getAccountDetail(accountMoneyTransferVO.getToAccountId());
		Assert.notNull(toAccountDetail, I18nUtil.language("validate.not_null", "toAccountDetail"));
		Assert.isTrue(toAccountDetail.getFundTransfer() == AccountFundTransfer.ALLOWABLE, I18nUtil.language("core.in_account_not_allowed_transfer"));
		Assert.isTrue(!toAccountDetail.getIsSimulate(), I18nUtil.language("core.simulation_account_not_transfer"));
		Assert.isTrue(fromAccountDetail.getClientId().equals(toAccountDetail.getClientId()), "");
		String fromCurrency = fromAccountDetail.getCurrencyUnit() == null || fromAccountDetail.getCurrencyUnit().isBlank() ? "USD" : fromAccountDetail.getCurrencyUnit().trim();
		String toCurrency = toAccountDetail.getCurrencyUnit() == null || toAccountDetail.getCurrencyUnit().isBlank() ? "USD" : toAccountDetail.getCurrencyUnit().trim();
		Assert.isTrue(fromCurrency.equalsIgnoreCase(toCurrency), I18nUtil.language("return.operation_fail"));

		Assert.isTrue(commonService.operateClientAuth(fromAccountDetail.getClientId()), I18nUtil.language("validate.no_data_permission"));
		// 资金划转
		return R.status(accountService.moneyTransfer(accountMoneyTransferVO));
	}

	/**
	 * 资金变更记录 分页
	 */
	@GetMapping("/moneyRecords")
	@ApiOperationSupport(order = 100)
	@PreAuth("hasPermission('core:account:moneyRecords')")
	@Operation(summary = "资金变更记录-分页", description = "传入moneyRecords")
	public R<IPage<MoneyRecordsVO>> list(@Valid MoneyRecordsSearchVO moneyRecordsSearchVO, Query query) {
		Assert.isTrue(commonService.operateAccountAuth(moneyRecordsSearchVO.getAccountId()), I18nUtil.language("validate.no_data_permission"));

		QueryWrapper<MoneyRecordsEntity> queryWrapper = new QueryWrapper<>();
		// 判断客户权限
		String[] userRole = AuthUtil.getUserRole().split(",");
		List<String> userRoleList = Arrays.asList(userRole);
		if (userRoleList.contains("client")){
			queryWrapper.eq("user_id", AuthUtil.getUserId());
		}
		if (moneyRecordsSearchVO.getAccountId() != null) queryWrapper.eq("account_id", moneyRecordsSearchVO.getAccountId());
		if (moneyRecordsSearchVO.getType() != null) queryWrapper.eq("type", moneyRecordsSearchVO.getType().getCode());
		if (moneyRecordsSearchVO.getStartTime() != null && moneyRecordsSearchVO.getEndTime() != null) queryWrapper.between("create_time", moneyRecordsSearchVO.getStartTime(), moneyRecordsSearchVO.getEndTime());
		queryWrapper.orderByDesc("create_time");
		queryWrapper.orderByDesc("id");
		IPage<MoneyRecordsEntity> pages = moneyRecordsService.page(Condition.getPage(query), queryWrapper);
		return R.data(MoneyRecordsWrapper.build().pageVO(pages));
	}

	/**
	 * 交易账户-盈亏
	 * @param accountId
	 * @return
	 */
	@ApiOperationSupport(order = 110)
	@GetMapping("/count/accountProfit")
	@Operation(summary = "交易账户-盈亏")
	public R<BigDecimal> accountProfit(@Parameter(description = "账户ID", required = true) @RequestParam(name = "accountId",required = true) Long accountId){
		// 查询交易账号盈亏
		Assert.isTrue(commonService.operateAccountAuth(accountId), I18nUtil.language("validate.no_data_permission"));
		R<BigDecimal> accountProfitR = orderListenerClient.accountProfit(accountId);
		BigDecimal profit = BigDecimal.ZERO;
		if (accountProfitR.isSuccess()) {
			BigDecimal bigDecimal = accountProfitR.getData();
			profit = null != accountProfitR.getData() ? bigDecimal : BigDecimal.valueOf(0);
		}
		return R.data(profit);
	}





}
