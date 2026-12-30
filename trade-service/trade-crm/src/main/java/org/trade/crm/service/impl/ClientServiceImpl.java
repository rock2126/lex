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
package org.trade.crm.service.impl;

import org.springblade.core.jwt.JwtUtil;
import org.springblade.common.utils.CustomerSessions;
import org.trade.crm.service.ClientPrivacy;
import java.util.Objects;
import com.baomidou.mybatisplus.core.conditions.query.QueryWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import io.jsonwebtoken.lang.Assert;
import lombok.extern.slf4j.Slf4j;
import org.springblade.common.constant.RedisLockConstant;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.redis.lock.RedisLock;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.system.entity.User;
import org.springblade.system.entity.UserInfo;
import org.springblade.system.enums.UserEnum;
import org.springblade.system.feign.ISysClient;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.IUserSearchClient;
import org.springblade.system.vo.SelectUserAccountVO;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.context.config.annotation.RefreshScope;
import org.springframework.context.annotation.Lazy;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springblade.common.cache.CacheKeys;
import org.springblade.core.cache.utils.CacheUtil;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.CollectionUtils;
import org.springframework.util.StringUtils;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.feign.IAccountClient;
import org.trade.core.feign.IAccountGroupClient;
import org.trade.core.vo.AccountGroupVO;
import org.trade.core.vo.detail.AccountCountVO;
import org.trade.core.vo.save.AccountCreateVO;
import org.trade.crm.constant.KeyConstant;
import org.trade.crm.constant.MockConstant;
import org.trade.crm.util.OtpGuard;
import org.trade.crm.entity.ClientEntity;
import org.trade.crm.entity.ClientGroupEntity;
import org.trade.crm.entity.KycAuthEntity;
import org.trade.crm.entity.OperationChannelRelayion;
import org.trade.crm.enums.UsableStatus;
import org.trade.crm.mapper.ClientMapper;
import org.trade.crm.service.ClientClosureService;
import org.trade.crm.mapper.OperationChannelRelayionMapper;
import org.trade.crm.service.IClientGroupService;
import org.trade.crm.service.IClientService;
import org.trade.crm.service.IKycAuthService;
import org.trade.crm.service.IUserService;
import org.trade.crm.vo.UserDetailVO;
import org.trade.crm.vo.detail.ClientGroupDetailVO;
import org.trade.crm.vo.save.*;
import org.trade.crm.vo.detail.ClientDetailVO;
import org.trade.crm.vo.detail.ClientUserVO;
import org.trade.crm.vo.page.ClientPageVO;
import org.trade.crm.vo.search.ClientSearchVO;
import org.trade.crm.wrapper.ClientGroupWrapper;
import org.trade.crm.wrapper.ClientWrapper;

import jakarta.annotation.Resource;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import java.util.stream.Collectors;

/**
 * 客户 服务实现类
 *
 * @author trade
 * @since 2024-05-20
 */
@Service
@RefreshScope
@Slf4j
public class ClientServiceImpl extends ServiceImpl<ClientMapper, ClientEntity> implements IClientService {

	@Autowired
	private IUserClient userClient;
	@Autowired
	private ClientClosureService closureService;
	@Autowired
	private IUserSearchClient userSearchClient;
	@Autowired
	private IAccountClient accountClient;
	@Autowired
	private ISysClient sysClient;
	@Autowired
	private IClientGroupService clientGroupService;

	@Autowired
	@Lazy
	private IKycAuthService kycAuthService;

	@Resource
	private IUserService userService;

	@Autowired
	private RedisTemplate redisTemplate;

	@Autowired
	private IAccountGroupClient accountGroupClient;

	@Autowired
	private OperationChannelRelayionMapper operationChannelRelayionMapper;

	@Value("${sms.open}")
	private Boolean smsOpen;

	@Override
	public ClientUserVO clientUser(Long id) {
		ClientEntity client = super.getById(id);
		Assert.notNull(client, I18nUtil.language("validate.not_null", "client"));
		R<User> userR = userClient.userInfoById(id);
		Assert.isTrue(userR.isSuccess() && userR.getData() != null, I18nUtil.language("validate.not_null", "userR"));

		ClientUserVO clientUser = new ClientUserVO();
		BeanUtils.copyProperties(client, clientUser);
		clientUser.setUserInfo(userR.getData());

		return clientUser;
	}

	@Override
	public ClientDetailVO detail(Long clientId) {
		// 查询客户信息
		ClientSearchVO clientSearch = new ClientSearchVO();
		clientSearch.setClientId(clientId);
		ClientDetailVO clientDetail = getClientDetailVO(clientSearch);

		// 客户组信息
		ClientGroupEntity clientGroup = clientGroupService.getById(clientDetail.getClientGroupId());
		ClientGroupDetailVO clientGroupDetail = new ClientGroupDetailVO();
		BeanUtils.copyProperties(clientGroup, clientGroupDetail);
		clientDetail.setClientGroup(clientGroupDetail);

		return clientDetail;
	}

	private ClientDetailVO getClientDetailVO(ClientSearchVO clientSearch) {
		Assert.notNull(clientSearch.getClientId(), I18nUtil.language("validate.not_null", "clientId"));
		IPage<ClientPageVO> pages = selectClientPage(new Page<>(1, 1, false), clientSearch);
		Assert.isTrue(!pages.getRecords().isEmpty(), I18nUtil.language("validate.not_null", "clientSearch"));
		ClientPageVO clientPageVO = pages.getRecords().get(0);

		ClientDetailVO clientDetail = new ClientDetailVO();
		BeanUtils.copyProperties(clientPageVO, clientDetail);

		// 查询客户账户统计信息
		R<List<AccountCountVO>> listR = accountClient.accountCount(clientDetail.getId());
		Assert.isTrue(listR.isSuccess() && listR.getData() != null, I18nUtil.language("crm.client_account_statistics_fail"));
		AccountCountVO clientAccountCount = new AccountCountVO();
		clientAccountCount.setId(clientDetail.getId());
		for (AccountCountVO accountCountVO : listR.getData()) {
			clientAccountCount.setAvailableBalance(clientAccountCount.getAvailableBalance().add(accountCountVO.getAvailableBalance()));
			clientAccountCount.setTotalTradeVolume(clientAccountCount.getTotalTradeVolume().add(accountCountVO.getTotalTradeVolume()));
			clientAccountCount.setTotalProfitLoss(clientAccountCount.getTotalProfitLoss().add(accountCountVO.getTotalProfitLoss()));
			clientAccountCount.setTotalDeposit(clientAccountCount.getTotalDeposit().add(accountCountVO.getTotalDeposit()));
			clientAccountCount.setTotalWithdrawal(clientAccountCount.getTotalWithdrawal().add(accountCountVO.getTotalWithdrawal()));
		}
		clientDetail.setAccountCount(clientAccountCount);
		return clientDetail;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientSaveVO.phone + '-' + #clientSaveVO.email")
	public String clientSave(ClientSaveVO clientSaveVO) {
		boolean manager = "Manager Client".equals(clientSaveVO.getRegistrationSource());
		if (manager) {
			requireManager();
			requireVisibleGroup(clientSaveVO.getClientGroupId());
		}
		String tenantId = manager ? AuthUtil.getTenantId() : "000000";

		if (!StringUtils.hasText(clientSaveVO.getPhone())) clientSaveVO.setPhone(null);
		if (!StringUtils.hasText(clientSaveVO.getEmail())) clientSaveVO.setEmail(null);
		checkContact(clientSaveVO.getPhone(), null, "crm.phone_used_already");
		checkContact(clientSaveVO.getEmail(), null, "crm.email_used_already");

		// 生成客户UID
		R<UserInfo> userInfoR = null;
		String uid = null;
		do {
			uid = String.valueOf(ThreadLocalRandom.current().nextInt(80000000, 90000000));
			// 验证生成UID账号是否重复
			userInfoR = userClient.userInfo(tenantId, uid);
			Assert.notNull(userInfoR, I18nUtil.language("validate.not_null", "userInfoR"));
			Assert.isTrue(userInfoR.isSuccess(), I18nUtil.language("validate.not_null", "userInfo"));
			// null-to-empty Jackson配置会将null数据序列化为{}，故需检查UserInfo.user字段而非data本身
		} while (userInfoR.getData() != null && userInfoR.getData().getUser() != null);
		Assert.notNull(uid, I18nUtil.language("crm.create_user_uid_fail"));

		// 保存客户
		ClientEntity clientEntity = new ClientEntity();
		BeanUtils.copyProperties(clientSaveVO, clientEntity, "id");
		Assert.isTrue(super.save(clientEntity) && clientEntity.getId() != null, I18nUtil.language("return.save_fail"));
		Long clientId = clientEntity.getId();
		boolean invited = Objects.equals(clientSaveVO.getUserType(), UserEnum.AGENT_USER.getCategory());
		List<AccountGroupVO> realGroups = invited ? List.of() : clientAccountGroup(clientId, false);
		List<AccountGroupVO> demoGroups = clientAccountGroup(clientId, true);
		Assert.isTrue(invited || !realGroups.isEmpty() || !demoGroups.isEmpty(), I18nUtil.language("core.account_group_disable"));
		clientSaveVO.setId(clientId);
		saveChannel(clientSaveVO);
		baseMapper.updateClientProfile(clientEntity.getId(), clientSaveVO.getProfile(), clientSaveVO.getRegistrationSource());
		// 保存用户
		User user = new User();
		BeanUtils.copyProperties(clientSaveVO, user);
		user.setPhoneAreaCode(clientSaveVO.getPhoneAreaCode());
		user.setAccount(uid);
		user.setTenantId(tenantId);
		if (!StringUtils.hasText(user.getLanguage())) user.setLanguage(LocaleContextHolder.getLocale().toLanguageTag());
		user.setId(clientEntity.getId());
		user.setUserType(UserEnum.WEB.getCategory());
		if (null != clientSaveVO.getUserType()) {
			//代理商邀请用户类型不能创建交易账户，默认只有WEB可以创建
			user.setUserType(clientSaveVO.getUserType());
		}
		user.setStatus(clientSaveVO.getStatus() == null ? Integer.valueOf(UsableStatus.ENABLE.getCode()) : Integer.valueOf(clientSaveVO.getStatus().getCode()));
		// 使用客户默认部门、岗位和角色
		user.setDeptId("1792377724824723458");
		user.setPostId("1792378801921990658");
		user.setRoleId("1792377441658871810");
		user.setCreateTime(new Date());
		R<Boolean> saveUserIdR = userClient.saveUser(user);
		Assert.isTrue(saveUserIdR.getCode() == 200 && saveUserIdR.getData(), saveUserIdR.getMsg());
		// Set the notification locale before registration notifications enter the queue.
		CacheUtil.put(CacheKeys.USER_LANGUAGE_KEY, "", user.getId(), user.getLanguage());
		redisTemplate.opsForValue().set(CacheKeys.USER_LANGUAGE_KEY + user.getId(), user.getLanguage());

		try {
			if (invited) {
				R<String> result = accountGroupClient.getAccountGroup(clientSaveVO.getAccountGroupId());
				Assert.isTrue(result != null && result.isSuccess(), I18nUtil.language("core.account_group_disable"));
				AccountGroupEntity group = com.alibaba.fastjson2.JSON.parseObject(result.getData(), AccountGroupEntity.class);
				Assert.isTrue(group != null && group.getId() != null && group.getId().equals(clientSaveVO.getAccountGroupId()),
					I18nUtil.language("core.account_group_disable"));
				openRegistrationAccount(clientId, group, true);
			} else if (!realGroups.isEmpty()) {
				openRegistrationAccount(clientId, realGroups.get(0), true);
			}
			if (!demoGroups.isEmpty()) {
				openRegistrationAccount(clientId, demoGroups.get(0), !invited && realGroups.isEmpty());
			}
		} catch (Exception e) {
			log.error("客户用户新增异常 {}", e.getClass().getSimpleName());
			throw new IllegalArgumentException("注册失败,请稍候再试");
		}

		return uid;
	}

	private void openRegistrationAccount(Long clientId, AccountGroupEntity group, boolean required) {
		R<AccountEntity> result = accountClient.addAccount(new AccountCreateVO(clientId, group.getId(), group.getGroupName(), null));
		AccountEntity account = result == null || !result.isSuccess() ? null : result.getData();
		if (account == null || account.getId() == null || !clientId.equals(account.getClientId())
			|| !group.getId().equals(account.getAccountGroupId())) {
			if (required) throw new IllegalArgumentException("注册失败,请稍候再试");
			log.error("创建模拟账户失败，code={}", result == null ? null : result.getCode());
		}
	}

	private void saveChannel(ClientSaveVO clientSaveVO) {
		if (StringUtils.isEmpty(clientSaveVO.getChannelId()) || StringUtils.isEmpty(clientSaveVO.getChannelName())) {
			clientSaveVO.setChannelId(123456l);
			clientSaveVO.setChannelName("Google");
		}
		OperationChannelRelayion channelRelayion = new OperationChannelRelayion();
		channelRelayion.setChannelId(clientSaveVO.getChannelId());
		channelRelayion.setChannelName(clientSaveVO.getChannelName());
		channelRelayion.setClientId(clientSaveVO.getId());
		channelRelayion.setCreateTime(new Date());
		Assert.isTrue(operationChannelRelayionMapper.insert(channelRelayion) == 1, I18nUtil.language("return.save_fail"));
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientUpdateVO.id")
	public Boolean clientUpdate(ClientUpdateVO clientUpdateVO) {
		requireManager();
		ClientSearchVO query = new ClientSearchVO();
		Assert.notNull(clientUpdateVO.getId(), I18nUtil.language("validate.not_null", "id"));
		query.setClientId(clientUpdateVO.getId());
		List<ClientPageVO> rows = selectClientPage(new Page<>(1, 1, false), query).getRecords();
		Assert.isTrue(!rows.isEmpty(), I18nUtil.language("validate.not_null", "client"));
		ClientPageVO clientEntity = rows.get(0);
		User current = clientEntity.getUserInfo();
		Assert.isTrue(current != null && clientUpdateVO.getId().equals(current.getId())
			&& AuthUtil.getTenantId().equals(current.getTenantId()), "Invalid client");
		if (clientUpdateVO.getStatus() != null) {
			Assert.isTrue(clientEntity.getClosureId() == null, "Client closure pending");
			return changeStatus(current, clientUpdateVO.getStatus());
		}
		if (clientUpdateVO.getClientGroupId() != null && !clientUpdateVO.getClientGroupId().equals(clientEntity.getClientGroupId())) {
			requireVisibleGroup(clientUpdateVO.getClientGroupId());
		}
		if (Boolean.TRUE.equals(clientEntity.getIsKycAuth())) clientUpdateVO.setRealName(null);
		normalizeContacts(clientUpdateVO, current);

		checkContact(clientUpdateVO.getPhone(), clientEntity.getId(), "crm.phone_used_already");
		checkContact(clientUpdateVO.getEmail(), clientEntity.getId(), "crm.email_used_already");

		ClientEntity changes = new ClientEntity();
		BeanUtils.copyProperties(clientUpdateVO, changes);
		if (changes.getClientGroupId() != null || changes.getAddress() != null || changes.getCountry() != null || changes.getRemark() != null) {
			Assert.isTrue(super.updateById(changes), I18nUtil.language("validate.not_null", "client"));
		}
		var profile = clientUpdateVO.getProfile();
		if (profile != null && (profile.getTags() != null || profile.getPreferredContact() != null || profile.getWechat() != null)) {
			baseMapper.updateClientProfile(clientEntity.getId(), profile, null);
		}
		User user = new User();
		BeanUtils.copyProperties(clientUpdateVO, user, "password", "status");
		updateProfile(user);
		if (user.getLanguage() != null && !user.getLanguage().equals(current.getLanguage())) {
			CacheUtil.put(CacheKeys.USER_LANGUAGE_KEY, "", user.getId(), user.getLanguage());
			redisTemplate.opsForValue().set(CacheKeys.USER_LANGUAGE_KEY + user.getId(), user.getLanguage());
		}
		return true;
	}

	private void updateProfile(User user) {
		user.setTenantId(AuthUtil.getTenantId());
		R<Boolean> result = userClient.updateUserInfo(user);
		Assert.isTrue(result.isSuccess() && Boolean.TRUE.equals(result.getData()), result.getMsg());
	}

	private boolean changeStatus(User current, UsableStatus status) {
		Assert.isTrue(!current.getId().equals(AuthUtil.getUserId()), "Cannot change own status");
		Assert.isTrue(Integer.valueOf(1).equals(current.getStatus()) || Integer.valueOf(0).equals(current.getStatus()), "Invalid client status");
		Integer target = Integer.valueOf(status.getCode());
		if (!target.equals(current.getStatus())) {
			User changes = new User();
			changes.setId(current.getId());
			changes.setStatus(target);
			updateProfile(changes);
		}
		if (status == UsableStatus.DISABLED) {
			JwtUtil.getRedisTemplate().opsForValue().set(CustomerSessions.key(current.getTenantId(), current.getId()),
				Long.toString(System.currentTimeMillis()));
			JwtUtil.removeAccessToken(current.getTenantId(), current.getId().toString());
			JwtUtil.removeRefreshToken(current.getTenantId(), current.getId().toString());
		}
		return true;
	}

	private static void requireManager() {
		String roles = AuthUtil.getUserRole();
		Long actor = AuthUtil.getUserId();
		Assert.isTrue(actor != null && actor > 0 && StringUtils.hasText(AuthUtil.getTenantId())
			&& StringUtils.hasText(roles) && !Arrays.asList(roles.split(",")).contains("client"), "Invalid CRM operator");
	}

	private void requireVisibleGroup(Long groupId) {
		Assert.isTrue(groupId != null && baseMapper.visibleGroup(groupId, AuthUtil.getTenantId(), scopedOperator()),
			I18nUtil.language("validate.not_null", "clientGroupId"));
	}

	private static Long scopedOperator() {
		String role = AuthUtil.getUserRole();
		Assert.isTrue(StringUtils.hasText(role), "Missing role");
		List<String> roles = Arrays.asList(role.split(","));
		if (!roles.contains("ordinary") && !roles.contains("client")) return null;
		return Objects.requireNonNull(AuthUtil.getUserId());
	}

	private void checkContact(String value, Long clientId, String duplicateMessage) {
		if (value == null) return;
		R<List<String>> result = userSearchClient.selectUserAccount(new SelectUserAccountVO(value, clientId));
		Assert.isTrue(result.isSuccess() && result.getData() != null, I18nUtil.language("validate.not_null", "selectUserAccount"));
		Assert.isTrue(result.getData().isEmpty(), I18nUtil.language(duplicateMessage));
	}

	private static void normalizeContacts(ClientUpdateVO changes, User current) {
		String phone = changes.getPhone();
		if (!StringUtils.hasText(phone) || phone.equals(ClientPrivacy.phone(current.getPhone()))) {
			if (StringUtils.hasText(phone)) {
				Assert.isTrue(changes.getPhoneAreaCode() == null || changes.getPhoneAreaCode().equals(current.getPhoneAreaCode()), "Invalid area code");
			}
			changes.setPhone(null);
			changes.setPhoneAreaCode(null);
		} else {
			Assert.isTrue(phone.matches("[0-9]{8,15}"), "Invalid phone");
			Assert.isTrue(changes.getPhoneAreaCode() != null && changes.getPhoneAreaCode().matches("[+][0-9]{1,4}"), "Invalid area code");
		}
		String email = changes.getEmail();
		if (!StringUtils.hasText(email) || email.equals(ClientPrivacy.email(current.getEmail()))) {
			changes.setEmail(null);
		} else {
			Assert.isTrue(email.length() >= 6 && email.length() <= 45 && email.matches("[^@*\\s]+@[^@*\\s]+[.][^@*\\s]+"), "Invalid email");
		}
	}

	@Override
	public Boolean clientDelete(String ids) {
		Assert.isTrue(ids != null && ids.matches("[1-9][0-9]{0,18}"), "请逐个客户申请注销");
		closureService.transition(Long.parseLong(ids), ClientClosureService.Action.REQUEST, null);
		return true;
	}

	@Override
	public List<AccountGroupVO> clientAccountGroup(Boolean isSimulate) {
		User user = userClient.userInfoById(AuthUtil.getUserId()).getData();
		//代理邀请的普通用户只看到自己的账户组
		if (user.getUserType().intValue() == 5) {
			List<AccountGroupVO> accountGroupVOS = baseMapper.clientAccountGroupByUserType(AuthUtil.getUserId(), isSimulate);
			return accountGroupVOS;
		}
		return baseMapper.clientAccountGroup(AuthUtil.getUserId(), isSimulate);
	}

	@Override
	public List<AccountGroupVO> clientAccountGroup(Long clientId, Boolean isSimulate) {
		return baseMapper.clientAccountGroup(clientId, isSimulate);
	}

	@Override
	public IPage<ClientPageVO> selectClientPage(IPage<ClientPageVO> page, ClientSearchVO clientSearch) {
		String tenantId = AuthUtil.getTenantId();
		Assert.isTrue(StringUtils.hasText(tenantId), "Missing tenant");
		clientSearch.setTenantId(tenantId);
		if (!StringUtils.isEmpty(clientSearch.getAccountGroupId())) {
			String[] accountGroupIds = clientSearch.getAccountGroupId().split(",");
			List<Long> accountGroupIdList = Arrays.stream(accountGroupIds).map(Long::valueOf).collect(Collectors.toList());
			clientSearch.setAccountGroupIdList(accountGroupIdList);
		}
		List<ClientPageVO> clientPageVOList = baseMapper.selectClientPage(page, clientSearch, scopedOperator());
		return page.setRecords(clientPageVOList);
	}

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientPhoneBindVO.phone")
	public Boolean bindPhone(ClientPhoneBindVO clientPhoneBindVO) {
		ClientUserVO clientUser = clientUser(AuthUtil.getUserId());
		String phone = clientUser.getUserInfo().getPhone();
		Assert.isTrue(phone == null || phone.trim().equals(""), I18nUtil.language("crm.already_bind_phone"));

		// 验证账号、邮箱、手机号是否重复
		R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(clientPhoneBindVO.getPhone(), null));
		Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
		List<String> accountList = listR.getData();
		Assert.isTrue(accountList.size() == 0, I18nUtil.language("crm.phone_used_already"));
		String dataKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_PHONE + clientPhoneBindVO.getPhone();
		Integer validateCode = (Integer) redisTemplate.opsForValue().get(dataKey);

		OtpGuard.verifyAndConsume(redisTemplate, dataKey,
			() -> userService.checkPhoneValidateCode(clientPhoneBindVO.getPhoneCode(), validateCode));
		User user = new User();
		user.setId(AuthUtil.getUserId());
		user.setPhone(clientPhoneBindVO.getPhone());
		user.setPhoneAreaCode(clientPhoneBindVO.getPhoneAreaCode());
		R<Boolean> booleanR = userClient.updateUserInfo(user);

		return booleanR != null && booleanR.getData();
	}

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientEmailBindVO.email")
	public Boolean bindEmail(ClientEmailBindVO clientEmailBindVO) {
		ClientUserVO clientUser = clientUser(AuthUtil.getUserId());
		String email = clientUser.getUserInfo().getEmail();
		Assert.isTrue(email == null || email.trim().equals(""), I18nUtil.language("crm.already_bind_email"));

		// 验证账号、邮箱、手机号是否重复
		R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(clientEmailBindVO.getEmail(), null));
		Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
		List<String> accountList = listR.getData();
		Assert.isTrue(accountList.size() == 0, I18nUtil.language("crm.email_used_already"));

		// 校验邮箱验证码（单次消费 + 失败锁定）
		String dataKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_EMAIL + clientEmailBindVO.getEmail();
		Integer validateCode = (Integer) redisTemplate.opsForValue().get(dataKey);

		OtpGuard.verifyAndConsume(redisTemplate, dataKey,
			() -> userService.checkEmailValidateCode(clientEmailBindVO.getEmailCode(), validateCode));

		User user = new User();
		user.setId(AuthUtil.getUserId());
		user.setEmail(clientEmailBindVO.getEmail());
		R<Boolean> booleanR = userClient.updateUserInfo(user);

		return booleanR != null && booleanR.getData();
	}

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientPhoneEditVO.newPhone")
	public Boolean editPhone(ClientPhoneEditVO clientPhoneEditVO) {
		ClientUserVO clientUser = clientUser(AuthUtil.getUserId());
		String phone = clientUser.getUserInfo().getPhone();
		// 校验旧手机验证码（单次消费 + 失败锁定）
		String oldKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_PHONE + phone;
		Integer oldCode = (Integer) redisTemplate.opsForValue().get(oldKey);
		OtpGuard.verifyAndConsume(redisTemplate, oldKey, () ->
			Assert.isTrue(clientPhoneEditVO.getOldPhoneCode() != null
				&& (clientPhoneEditVO.getOldPhoneCode().equals(oldCode)
					|| (Boolean.FALSE.equals(smsOpen) && clientPhoneEditVO.getOldPhoneCode().equals(MockConstant.MOCK_CODE))),
				I18nUtil.language("crm.old_phone_verification_code_error")));

		String newKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_PHONE + clientPhoneEditVO.getNewPhone();
		Integer newCode = (Integer) redisTemplate.opsForValue().get(newKey);
		OtpGuard.verifyAndConsume(redisTemplate, newKey,
			() -> userService.checkPhoneValidateCode(clientPhoneEditVO.getNewPhoneCode(), newCode));

		// 验证账号、邮箱、手机号是否重复
		R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(clientPhoneEditVO.getNewPhone(), AuthUtil.getUserId()));
		Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
		List<String> accountList = listR.getData();
		Assert.isTrue(accountList.size() == 0, I18nUtil.language("crm.phone_used_already"));

		User user = new User();
		user.setId(AuthUtil.getUserId());
		user.setPhone(clientPhoneEditVO.getNewPhone());
		user.setPhoneAreaCode(clientPhoneEditVO.getPhoneAreaCode());
		// 更新登录账户
		R<String> paramValue = sysClient.getParamValue("trade.recharge");
		if (paramValue.isSuccess() && "PHONE".equalsIgnoreCase(paramValue.getData()))
			user.setAccount(clientPhoneEditVO.getNewPhone());

		R<Boolean> booleanR = userClient.updateUserInfo(user);
		return booleanR != null && booleanR.getData();
	}

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#clientEmailEditVO.newEmail")
	public Boolean editEmail(ClientEmailEditVO clientEmailEditVO) {
		ClientUserVO clientUser = clientUser(AuthUtil.getUserId());
		String email = clientUser.getUserInfo().getEmail();
		// 校验旧邮箱验证码（单次消费 + 失败锁定，不再受 !smsOpen 绕过影响）
		String oldKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_EMAIL + email;
		Integer oldCode = (Integer) redisTemplate.opsForValue().get(oldKey);
		OtpGuard.verifyAndConsume(redisTemplate, oldKey,
			() -> userService.checkEmailValidateCode(clientEmailEditVO.getOldEmailCode(), oldCode));

		String newKey = KeyConstant.CODE_KEY_PREFIX + KeyConstant.VALIDATE_CODE_EMAIL + clientEmailEditVO.getNewEmail();
		Integer newCode = (Integer) redisTemplate.opsForValue().get(newKey);
		OtpGuard.verifyAndConsume(redisTemplate, newKey,
			() -> userService.checkEmailValidateCode(clientEmailEditVO.getNewEmailCode(), newCode));

		// 验证账号、邮箱、手机号是否重复
		R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(clientEmailEditVO.getNewEmail(), AuthUtil.getUserId()));
		Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
		List<String> accountList = listR.getData();
		Assert.isTrue(accountList.size() == 0, I18nUtil.language("crm.email_used_already"));

		User user = new User();
		user.setId(AuthUtil.getUserId());
		user.setEmail(clientEmailEditVO.getNewEmail());
		// 更新登录账户
		R<String> paramValue = sysClient.getParamValue("trade.recharge");
		if (paramValue.isSuccess() && "EMAIL".equalsIgnoreCase(paramValue.getData()))
			user.setAccount(clientEmailEditVO.getNewEmail());

		R<Boolean> booleanR = userClient.updateUserInfo(user);
		return booleanR != null && booleanR.getData();
	}

	@Override
	public ClientEntity getClientInfo(Long clientId) {
		return super.getById(clientId);
	}

	@Override
	public R<UserDetailVO> getUserDetailList(List<Long> userIdList) {
		QueryWrapper<KycAuthEntity> queryWrapper = new QueryWrapper<>();
		queryWrapper.in("client_id", userIdList);
		List<KycAuthEntity> authEntities = kycAuthService.getBaseMapper().selectList(queryWrapper);
		UserDetailVO userDetailVO = new UserDetailVO();
		userDetailVO.setKycAuthEntityList(authEntities);
		R<List<User>> r = userClient.userInfoByIdList(userIdList);
		userDetailVO.setUserList(r.getData());
		return R.data(userDetailVO);
	}

	@Override
	public Boolean getUserKycFlag(Long userId) {
		QueryWrapper<KycAuthEntity> queryWrapper = new QueryWrapper<>();
		queryWrapper.in("client_id", userId);
		List<KycAuthEntity> authEntities = kycAuthService.getBaseMapper().selectList(queryWrapper);
		if (!CollectionUtils.isEmpty(authEntities) && authEntities.get(0).getStatus().equals("20")) {
			return Boolean.TRUE;
		}
		return Boolean.FALSE;
	}

}
