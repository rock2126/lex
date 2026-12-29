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

import cn.hutool.crypto.symmetric.AES;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;
import com.baomidou.mybatisplus.extension.service.impl.ServiceImpl;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.lang.Assert;
import jakarta.servlet.http.HttpServletRequest;
import org.springblade.common.constant.RedisLockConstant;
import org.springblade.common.utils.I18nUtil;
import org.springblade.core.jwt.JwtUtil;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.redis.lock.RedisLock;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.StringUtil;
import org.springblade.core.tool.utils.WebUtil;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import java.util.concurrent.TimeUnit;
import org.springblade.system.entity.User;
import org.springblade.system.entity.UserInfo;
import org.springblade.system.enums.UserEnum;
import org.springblade.system.feign.IUserClient;
import org.springblade.system.feign.IUserSearchClient;
import org.springblade.system.vo.SelectUserAccountVO;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.trade.crm.constant.CommonConstants;
import org.trade.crm.dto.ManagerDTO;
import org.trade.crm.dto.UserGoogleAuthRecord;
import org.trade.crm.dto.VerifyGoogleCodeDTO;
import org.trade.crm.dto.VerifySecretDTO;
import org.trade.crm.entity.ManagerEntity;
import org.trade.crm.enums.GoogleEnum;
import org.trade.crm.mapper.ManagerMapper;
import org.trade.crm.mapper.UserGoogleAuthMapper;
import org.trade.crm.service.IClientService;
import org.trade.crm.service.IManagerService;
import org.trade.crm.util.AesUtils;
import org.trade.crm.util.GoogleAuthenticatorUtils;
import org.trade.crm.vo.GoogleAuthDeviceVO;
import org.trade.crm.vo.GoogleSecretVo;
import org.trade.crm.vo.ResetGoogleDTO;
import org.trade.crm.vo.save.ManagerSaveVO;
import org.trade.crm.vo.search.ManagerSearchVO;

import jakarta.annotation.Resource;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

import static org.trade.crm.util.AesUtils.getAes;

/**
 * 经理用户 服务实现类
 *
 * @author trade
 * @since 2024-05-19
 */
@Service
public class ManagerServiceImpl extends ServiceImpl<ManagerMapper, ManagerEntity> implements IManagerService {

	@Resource
	private IUserClient userClient;
	@Autowired
	private IUserSearchClient userSearchClient;
	@Autowired
	private IClientService clientService;
	@Autowired
	private UserGoogleAuthMapper userGoogleAuthMapper;

	private static final PasswordEncoder ENCODER = new BCryptPasswordEncoder();

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#managerSaveVO.account")
	public Boolean managerSave(ManagerSaveVO managerSaveVO) {
		// 验证账号、邮箱、手机号是否重复
		if (managerSaveVO.getPhone() != null && !managerSaveVO.getPhone().trim().equals("")) {
			R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(managerSaveVO.getPhone(), null));
			Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
			List<String> accountPhoneList = listR.getData();
			Assert.isTrue(accountPhoneList.size() == 0, I18nUtil.language("crm.phone_used_already"));
		} else managerSaveVO.setPhone(null);
		if (managerSaveVO.getEmail() != null && !managerSaveVO.getEmail().trim().equals("")) {
			R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(managerSaveVO.getEmail(), null));
			Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
			List<String> accountEmailList = listR.getData();
			Assert.isTrue(accountEmailList.size() == 0, I18nUtil.language("crm.email_used_already"));
		} else managerSaveVO.setEmail(null);
		// 验证账号是否重复
		R<UserInfo> userInfoR = userClient.userInfo("000000", managerSaveVO.getAccount());
		Assert.isTrue(userInfoR.isSuccess() && userInfoR.getData() == null, I18nUtil.language("crm.account_already_exists"));

		// 管理账户由运营端填写，并已完成唯一性校验

		// 保存经理
		ManagerEntity managerEntity = new ManagerEntity();
		BeanUtils.copyProperties(managerSaveVO, managerEntity);
		boolean save = super.saveOrUpdate(managerEntity);

		if (save) {
			// 保存用户
			User user = new User();
			BeanUtils.copyProperties(managerSaveVO, user);
			user.setPhoneAreaCode(managerSaveVO.getPhoneAreaCode());
			user.setId(managerEntity.getId());
			user.setUserType(UserEnum.WEB.getCategory());
			// 使用经理默认部门和岗位
			user.setDeptId("1123598813738675202");
			user.setPostId("1792045761471467521");
			user.setCreateTime(new Date());
			if (managerSaveVO.getRoleId() == null) user.setRoleId("1792379483752243201");
			R<Boolean> saveUserR = userClient.saveUser(user);
			Assert.isTrue(saveUserR.getCode() == 200 && saveUserR.getData(), saveUserR.getMsg());
		}
		return save;
	}

	@Override
	@Transactional
	@RedisLock(value = RedisLockConstant.LOCK_CRM_USER, param = "#managerSaveVO.account")
	public Boolean managerUpdate(ManagerSaveVO managerSaveVO) {
		ManagerEntity managerEntity = super.getById(managerSaveVO.getId());

		// 验证账号、邮箱、手机号是否重复
		if (managerSaveVO.getPhone() != null && !managerSaveVO.getPhone().trim().equals("")) {
			R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(managerSaveVO.getPhone(), managerEntity.getId()));
			Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
			List<String> accountPhoneList = listR.getData();
			Assert.isTrue(accountPhoneList.size() == 0, I18nUtil.language("crm.phone_used_already"));
		} else managerSaveVO.setPhone(null);
		if (managerSaveVO.getEmail() != null && !managerSaveVO.getEmail().trim().equals("")) {
			R<List<String>> listR = userSearchClient.selectUserAccount(new SelectUserAccountVO(managerSaveVO.getEmail(), managerEntity.getId()));
			Assert.isTrue(listR.isSuccess(), I18nUtil.language("validate.not_null", "selectUserAccount"));
			List<String> accountEmailList = listR.getData();
			Assert.isTrue(accountEmailList.size() == 0, I18nUtil.language("crm.email_used_already"));
		} else managerSaveVO.setEmail(null);
		// 验证账号是否重复
		R<UserInfo> userInfoR = userClient.userInfo("000000", managerSaveVO.getAccount());
		Assert.isTrue((userInfoR.isSuccess() && userInfoR.getData() == null)
				|| (userInfoR.isSuccess() && userInfoR.getData() != null && userInfoR.getData().getUser().getId().equals(managerEntity.getId())),
			I18nUtil.language("crm.account_already_exists"));

		// 保存经理
		BeanUtils.copyProperties(managerSaveVO, managerEntity);
		boolean update = super.saveOrUpdate(managerEntity);

		if (update) {
			// 保存用户
			User user = new User();
			BeanUtils.copyProperties(managerSaveVO, user);
			user.setPhoneAreaCode(managerSaveVO.getPhoneAreaCode());
			R<Boolean> updateUserR = userClient.updateUser(user);
			Assert.isTrue(updateUserR.getCode() == 200 && updateUserR.getData(), updateUserR.getMsg());
		}
		return update;
	}

	@Override
	public R<Boolean> managerDelete(String ids) {
		return userClient.removeUser(ids);
	}

	@Override
	public Boolean operateAuth(Long clientId, Long managerId) {
		Integer count = baseMapper.operateAuth(clientId, managerId);
		return count > 0;
	}

	@Override
	public IPage<ManagerDTO> selectManagerPage(IPage<ManagerDTO> page, ManagerSearchVO managerSearch) {
		return page.setRecords(baseMapper.selectManagerPage(page, managerSearch));
	}

	private static final String TWO_FACTOR_PENDING_KEY_PREFIX = "blade:token:2fa:pending:";
	private static final String TWO_FACTOR_REFRESH_LINK_PREFIX = "blade:token:2fa:refresh-link:";
	private static final String TWO_FACTOR_BIND_SECRET_PREFIX = "blade:token:2fa:bind-secret:";
	private static final String TWO_FACTOR_FAIL_COUNT_PREFIX = "blade:token:2fa:fail:";
	private static final int TWO_FACTOR_BIND_SECRET_TTL_SECONDS = 900;
	private static final int TWO_FACTOR_MAX_FAIL_ATTEMPTS = 5;
	private static final int TWO_FACTOR_FAIL_WINDOW_SECONDS = 300;
	private static final int MAX_GOOGLE_AUTH_DEVICES = 20;
	private static final int MAX_GOOGLE_AUTH_LABEL_LENGTH = 64;
	private static final String DEFAULT_GOOGLE_AUTH_LABEL = "默认验证器";
	private static final String DEFAULT_TENANT_ID = "000000";
	private static final RedisScript<Long> RECORD_TWO_FACTOR_FAILURE = RedisScript.of("""
		local count = redis.call('INCR', KEYS[1])
		if count == 1 then redis.call('EXPIRE', KEYS[1], %d) end
		return count
		""".formatted(TWO_FACTOR_FAIL_WINDOW_SECONDS), Long.class);

	/**
	 * 校验目标用户归属：默认仅允许本人操作，超级管理员可代为管理其他系统用户
	 */
	private Long resolveAuthorizedTargetUserId(Long requestedUserId, boolean allowAdminForOthers) {
		Long currentUserId = AuthUtil.getUserId();
		if (currentUserId == null) {
			throw new ServiceException("登录状态已失效，请重新登录");
		}
		if (requestedUserId == null || requestedUserId.equals(currentUserId)) {
			return currentUserId;
		}
		if (allowAdminForOthers && AuthUtil.isAdministrator()) {
			return requestedUserId;
		}
		throw new ServiceException("无权操作其他用户的谷歌验证器");
	}

	private void checkTwoFactorRateLimit(Long userId) {
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate == null || userId == null) {
			return;
		}
		// INCR 写入十进制字符串，GETRANGE 按字符串读取，避免 JWT 模板的 JDK 值反序列化。
		String count = redisTemplate.opsForValue().get(TWO_FACTOR_FAIL_COUNT_PREFIX + userId, 0, -1);
		if (StringUtil.isNotBlank(count) && Long.parseLong(count) >= TWO_FACTOR_MAX_FAIL_ATTEMPTS) {
			throw new ServiceException("验证码错误次数过多，请 5 分钟后再试");
		}
	}

	private void recordTwoFactorFailure(Long userId) {
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate == null || userId == null) {
			return;
		}
		redisTemplate.execute(RECORD_TWO_FACTOR_FAILURE, List.of(TWO_FACTOR_FAIL_COUNT_PREFIX + userId));
	}

	private void clearTwoFactorFailure(Long userId) {
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate == null || userId == null) {
			return;
		}
		redisTemplate.delete(TWO_FACTOR_FAIL_COUNT_PREFIX + userId);
	}

	private void clearCurrentTokenPendingTwoFactor() {
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		HttpServletRequest request = WebUtil.getRequest();
		if (redisTemplate == null || request == null) {
			return;
		}
		String auth = request.getHeader("Blade-Auth");
		if (StringUtil.isBlank(auth)) {
			auth = request.getParameter("Blade-Auth");
		}
		if (StringUtil.isBlank(auth)) {
			return;
		}
		String token = JwtUtil.getToken(auth);
		Claims claims = JwtUtil.parseJWT(token);
		if (claims == null || StringUtil.isBlank(claims.getId())) {
			return;
		}
		String jti = claims.getId();
		redisTemplate.delete(TWO_FACTOR_PENDING_KEY_PREFIX + jti);
		Object linkedRefreshJti = redisTemplate.opsForValue().get(TWO_FACTOR_REFRESH_LINK_PREFIX + jti);
		if (linkedRefreshJti != null) {
			redisTemplate.delete(TWO_FACTOR_PENDING_KEY_PREFIX + String.valueOf(linkedRefreshJti));
			redisTemplate.delete(TWO_FACTOR_REFRESH_LINK_PREFIX + jti);
		}
	}

	private boolean hasLegacyGoogleSecret(User user) {
		return user != null
			&& Integer.valueOf(GoogleEnum.GOOGLE_STATUS_YES.getStatus()).equals(user.getGoogleStatus())
			&& StringUtil.isNotBlank(user.getGoogleSecretKey());
	}

	private String resolveTenantId(User user) {
		return user != null && StringUtil.isNotBlank(user.getTenantId()) ? user.getTenantId() : DEFAULT_TENANT_ID;
	}

	private Date resolveLegacyCreateTime(User user) {
		if (user.getUpdateTime() != null) {
			return user.getUpdateTime();
		}
		if (user.getCreateTime() != null) {
			return user.getCreateTime();
		}
		return new Date();
	}

	private UserGoogleAuthRecord buildLegacyGoogleAuthRecord(User user, boolean includeSyntheticId) {
		UserGoogleAuthRecord record = new UserGoogleAuthRecord();
		if (includeSyntheticId) {
			record.setId(user.getId());
		}
		record.setTenantId(resolveTenantId(user));
		record.setUserId(user.getId());
		record.setLabel(DEFAULT_GOOGLE_AUTH_LABEL);
		record.setSecretKey(user.getGoogleSecretKey().trim());
		record.setCreateUser(user.getId());
		record.setCreateTime(resolveLegacyCreateTime(user));
		record.setIsDeleted(0);
		return record;
	}

	private List<UserGoogleAuthRecord> loadActiveGoogleAuthDevices(User user) {
		List<UserGoogleAuthRecord> active = new ArrayList<>();
		if (userGoogleAuthMapper != null) {
			List<UserGoogleAuthRecord> stored = userGoogleAuthMapper.selectActiveByUserId(user.getId());
			if (stored != null) {
				active.addAll(stored);
			}
		}
		if (active.isEmpty() && hasLegacyGoogleSecret(user)) {
			active.add(buildLegacyGoogleAuthRecord(user, true));
		}
		return active;
	}

	private List<UserGoogleAuthRecord> syncAndLoadActiveGoogleAuthDevices(User user) {
		List<UserGoogleAuthRecord> active = new ArrayList<>();
		if (userGoogleAuthMapper == null) {
			if (hasLegacyGoogleSecret(user)) {
				active.add(buildLegacyGoogleAuthRecord(user, false));
			}
			return active;
		}
		List<UserGoogleAuthRecord> stored = userGoogleAuthMapper.selectActiveByUserId(user.getId());
		if (stored != null) {
			active.addAll(stored);
		}
		if (active.isEmpty() && hasLegacyGoogleSecret(user)) {
			UserGoogleAuthRecord legacy = buildLegacyGoogleAuthRecord(user, true);
			userGoogleAuthMapper.insertDevice(legacy);
			active.add(legacy);
		}
		return active;
	}

	private String trimAndValidateLabel(String rawLabel) {
		String trimmed = rawLabel == null ? "" : rawLabel.trim();
		if (trimmed.length() > MAX_GOOGLE_AUTH_LABEL_LENGTH) {
			throw new ServiceException("验证器备注名长度不能超过 64 个字符");
		}
		return trimmed;
	}

	private UserGoogleAuthRecord findMatchingDevice(String googleCode, List<UserGoogleAuthRecord> devices) {
		for (UserGoogleAuthRecord device : devices) {
			if (Boolean.TRUE.equals(GoogleAuthenticatorUtils.authcode(googleCode, device.getSecretKey()))) {
				return device;
			}
		}
		return null;
	}

	@Override
	public List<GoogleAuthDeviceVO> listGoogleAuthDevices(Long userId) {
		Long targetUserId = resolveAuthorizedTargetUserId(userId, true);
		User user = userClient.userInfoById(targetUserId).getData();
		if (user == null) {
			throw new ServiceException("用户不存在");
		}
		List<UserGoogleAuthRecord> activeDevices = loadActiveGoogleAuthDevices(user);
		List<GoogleAuthDeviceVO> result = new ArrayList<>(activeDevices.size());
		for (UserGoogleAuthRecord device : activeDevices) {
			GoogleAuthDeviceVO vo = new GoogleAuthDeviceVO();
			vo.setId(device.getId());
			vo.setLabel(device.getLabel());
			vo.setCreateTime(device.getCreateTime());
			vo.setLastUsedTime(device.getLastUsedTime());
			result.add(vo);
		}
		return result;
	}

	@Override
	public R<GoogleSecretVo> createGoogleScret(Long userId) {
		return createGoogleScret(userId, null);
	}

	@Override
	public R<GoogleSecretVo> createGoogleScret(Long userId, String label) {
		Long targetUserId = resolveAuthorizedTargetUserId(userId, true);
		String trimmedLabel = trimAndValidateLabel(label);
		User user = userClient.userInfoById(targetUserId).getData();
		if (user == null) {
			throw new ServiceException("用户不存在");
		}
		List<UserGoogleAuthRecord> activeDevices = loadActiveGoogleAuthDevices(user);
		int activeCount = activeDevices.size();
		if (activeCount >= MAX_GOOGLE_AUTH_DEVICES) {
			throw new ServiceException("单个账号最多绑定 20 个谷歌验证器");
		}
		String secretKey = GoogleAuthenticatorUtils.generateSecretKey();
		String accountDisplay = trimmedLabel.isEmpty() ? user.getAccount() : user.getAccount() + " (" + trimmedLabel + ")";
		String qrBarcodeURL = GoogleAuthenticatorUtils.getQRBarcodeURL(GoogleAuthenticatorUtils.MANGE_FORMAT, accountDisplay, secretKey);
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate != null) {
			redisTemplate.opsForValue().set(
				TWO_FACTOR_BIND_SECRET_PREFIX + targetUserId,
				secretKey,
				TWO_FACTOR_BIND_SECRET_TTL_SECONDS,
				TimeUnit.SECONDS
			);
		}
		GoogleSecretVo googleSecretVo = new GoogleSecretVo();
		googleSecretVo.setSecret(secretKey);
		googleSecretVo.setQrCode(qrBarcodeURL);
		googleSecretVo.setGoogleStatus(activeCount > 0 ? GoogleEnum.GOOGLE_STATUS_YES.getStatus() : GoogleEnum.GOOGLE_STATUS_NO.getStatus());
		googleSecretVo.setBoundCount(activeCount);
		return R.data(googleSecretVo);
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public Boolean verifyGoogleScret(VerifySecretDTO verifySecretDTO) {
		Long targetUserId = resolveAuthorizedTargetUserId(verifySecretDTO.getUserId(), true);
		checkTwoFactorRateLimit(targetUserId);
		String trimmedLabel = trimAndValidateLabel(verifySecretDTO.getLabel());
		User user = userClient.userInfoById(targetUserId).getData();
		if (user == null) {
			throw new ServiceException("用户不存在");
		}
		List<UserGoogleAuthRecord> activeDevices = syncAndLoadActiveGoogleAuthDevices(user);
		if (activeDevices.size() >= MAX_GOOGLE_AUTH_DEVICES) {
			throw new ServiceException("单个账号最多绑定 20 个谷歌验证器");
		}

		String secretToVerify = verifySecretDTO.getSecret();
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate != null) {
			Object pendingSecretObj = redisTemplate.opsForValue().get(TWO_FACTOR_BIND_SECRET_PREFIX + targetUserId);
			if (pendingSecretObj == null) {
				throw new ServiceException("绑定密钥已过期，请刷新二维码后重试");
			}
			String pendingSecret = String.valueOf(pendingSecretObj);
			if (!pendingSecret.equals(secretToVerify)) {
				throw new ServiceException("绑定密钥不匹配，请刷新二维码后重试");
			}
			secretToVerify = pendingSecret;
		}

		Boolean authcode = GoogleAuthenticatorUtils.authcode(verifySecretDTO.getGoogleCode(), secretToVerify);
		if (!Boolean.TRUE.equals(authcode)) {
			recordTwoFactorFailure(targetUserId);
			Assert.isTrue(false, I18nUtil.language("crm.google_fail"));
		}

		String finalLabel = trimmedLabel.isEmpty()
			? (activeDevices.isEmpty() ? DEFAULT_GOOGLE_AUTH_LABEL : "验证器 #" + (activeDevices.size() + 1))
			: trimmedLabel;
		UserGoogleAuthRecord record = new UserGoogleAuthRecord();
		record.setId(IdWorker.getId());
		record.setTenantId(resolveTenantId(user));
		record.setUserId(targetUserId);
		record.setLabel(finalLabel);
		record.setSecretKey(secretToVerify);
		record.setCreateUser(AuthUtil.getUserId());
		record.setCreateTime(new Date());
		record.setIsDeleted(0);
		int inserted = userGoogleAuthMapper.insertDevice(record);
		if (inserted != 1) {
			log.error("写入谷歌验证器绑定记录失败，userId：" + targetUserId);
			throw new IllegalArgumentException("Failed to bind Google verification code");
		}

		User temp = new User();
		temp.setId(user.getId());
		temp.setGoogleStatus(GoogleEnum.GOOGLE_STATUS_YES.getStatus());
		if (StringUtil.isBlank(user.getGoogleSecretKey())) {
			temp.setGoogleSecretKey(secretToVerify);
		}
		R<Boolean> r = this.userClient.updateUser(temp);
		if (!r.isSuccess() || Boolean.FALSE.equals(r.getData())) {
			log.error("修改谷歌验证绑定状态失败，userId：" + targetUserId);
			throw new IllegalArgumentException("Failed to bind Google verification code");
		}
		clearTwoFactorFailure(targetUserId);
		if (redisTemplate != null) {
			redisTemplate.delete(TWO_FACTOR_BIND_SECRET_PREFIX + targetUserId);
		}
		return true;
	}

	@Override
	@Transactional(rollbackFor = Exception.class)
	public Boolean resetGoogle(ResetGoogleDTO resetGoogleDTO) {
		Long currentUserId = AuthUtil.getUserId();
		Long targetUserId = resolveAuthorizedTargetUserId(resetGoogleDTO.getUserId(), true);
		User user = userClient.userInfoById(targetUserId).getData();
		if (user == null) {
			throw new ServiceException("用户不存在");
		}

		List<UserGoogleAuthRecord> activeDevices = syncAndLoadActiveGoogleAuthDevices(user);
		boolean isSelfUnbind = targetUserId.equals(currentUserId);
		if (isSelfUnbind && !activeDevices.isEmpty()) {
			checkTwoFactorRateLimit(targetUserId);
			if (StringUtil.isBlank(resetGoogleDTO.getGoogleCode())) {
				throw new ServiceException("请输入当前 6 位谷歌验证码后再解除绑定");
			}
			UserGoogleAuthRecord matched = findMatchingDevice(resetGoogleDTO.getGoogleCode(), activeDevices);
			if (matched == null) {
				recordTwoFactorFailure(targetUserId);
				Assert.isTrue(false, I18nUtil.language("crm.google_fail"));
			}
		}

		List<UserGoogleAuthRecord> remaining = List.of();
		if (userGoogleAuthMapper != null) {
			if (resetGoogleDTO.getAuthenticatorId() != null) {
				int affected = userGoogleAuthMapper.softDeleteByIdAndUserId(resetGoogleDTO.getAuthenticatorId(), targetUserId);
				if (affected == 0) {
					throw new ServiceException("未找到对应的谷歌验证器记录");
				}
			} else {
				userGoogleAuthMapper.softDeleteAllByUserId(targetUserId);
			}
			List<UserGoogleAuthRecord> queried = userGoogleAuthMapper.selectActiveByUserId(targetUserId);
			if (queried != null) {
				remaining = queried;
			}
		}

		User update = new User();
		update.setId(user.getId());
		if (remaining.isEmpty()) {
			update.setGoogleStatus(GoogleEnum.GOOGLE_STATUS_NO.getStatus());
			update.setGoogleSecretKey("");
		} else {
			update.setGoogleStatus(GoogleEnum.GOOGLE_STATUS_YES.getStatus());
			update.setGoogleSecretKey(remaining.get(0).getSecretKey());
		}
		R<Boolean> updateR = this.userClient.updateUser(update);
		if (!updateR.isSuccess() || Boolean.FALSE.equals(updateR.getData())) {
			log.error("调用用户服务重置谷歌验证码失败，userId：" + targetUserId);
			throw new IllegalArgumentException("Failed to reset Google verification code");
		}
		clearTwoFactorFailure(targetUserId);
		RedisTemplate<String, Object> redisTemplate = JwtUtil.getRedisTemplate();
		if (redisTemplate != null) {
			redisTemplate.delete(TWO_FACTOR_BIND_SECRET_PREFIX + targetUserId);
		}
		return true;
	}

	@Override
	public Boolean checkGoogleCode(VerifyGoogleCodeDTO resetGoogleDTO) {
		Long currentUserId = AuthUtil.getUserId();
		if (currentUserId == null) {
			throw new ServiceException("登录状态已失效，请重新登录");
		}
		checkTwoFactorRateLimit(currentUserId);
		User user = userClient.userInfoById(currentUserId).getData();
		if (user == null) {
			throw new ServiceException("当前账号未绑定谷歌验证器");
		}
		List<UserGoogleAuthRecord> candidates = new ArrayList<>();
		if (userGoogleAuthMapper != null) {
			List<UserGoogleAuthRecord> stored = userGoogleAuthMapper.selectActiveByUserId(currentUserId);
			if (stored != null) {
				candidates.addAll(stored);
			}
		}
		if (candidates.isEmpty() && StringUtil.isNotBlank(user.getGoogleSecretKey())) {
			candidates.add(buildLegacyGoogleAuthRecord(user, false));
		}
		if (candidates.isEmpty()) {
			throw new ServiceException("当前账号未绑定谷歌验证器");
		}
		UserGoogleAuthRecord matched = findMatchingDevice(resetGoogleDTO.getGoogleCode(), candidates);
		if (matched == null) {
			recordTwoFactorFailure(currentUserId);
			Assert.isTrue(false, I18nUtil.language("crm.google_fail"));
		}
		if (matched.getId() != null && userGoogleAuthMapper != null) {
			userGoogleAuthMapper.touchLastUsedTime(matched.getId(), new Date());
		}
		clearTwoFactorFailure(currentUserId);
		clearCurrentTokenPendingTwoFactor();
		return true;
	}

	@Override
	public Boolean userId(Long userId) {
		Long targetUserId = resolveAuthorizedTargetUserId(userId, true);
		R<User> userR = userClient.userInfoById(targetUserId);
		User user = userR.getData();
		if (user == null) {
			return false;
		}
		if (userGoogleAuthMapper != null) {
			List<UserGoogleAuthRecord> stored = userGoogleAuthMapper.selectActiveByUserId(targetUserId);
			if (stored != null && !stored.isEmpty()) {
				return true;
			}
		}
		Integer googleStatus = user.getGoogleStatus();
		return googleStatus != null && googleStatus.equals(1);
	}

}
