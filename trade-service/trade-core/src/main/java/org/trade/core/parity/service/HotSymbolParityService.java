package org.trade.core.parity.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import lombok.RequiredArgsConstructor;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.trade.core.parity.dto.HotSymbolDTOs.AddHotSymbolParams;
import org.trade.core.parity.dto.HotSymbolDTOs.GuestQuoteConfig;
import org.trade.core.parity.dto.HotSymbolDTOs.HotSymbolItem;
import org.trade.core.parity.dto.HotSymbolDTOs.SaveGuestConfigParams;
import org.trade.core.parity.entity.GuestQuoteConfigEntity;
import org.trade.core.parity.entity.HotSymbolEntity;
import org.trade.core.parity.mapper.GuestQuoteConfigMapper;
import org.trade.core.parity.mapper.HotSymbolMapper;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class HotSymbolParityService {

	public static final String DEFAULT_GUEST_GROUP_PATH = "Real/FREE_QUOTE";

	private final HotSymbolMapper hotSymbolMapper;
	private final GuestQuoteConfigMapper guestQuoteConfigMapper;

	public List<HotSymbolItem> listHotSymbols() {
		String tenantId = ParityJsonSupport.requireTenantId();
		return hotSymbolMapper.selectList(new LambdaQueryWrapper<HotSymbolEntity>()
				.eq(HotSymbolEntity::getTenantId, tenantId)
				.eq(HotSymbolEntity::getIsDeleted, 0)
				.orderByAsc(HotSymbolEntity::getSortOrder)
				.orderByAsc(HotSymbolEntity::getId))
			.stream()
			.map(this::toItemDTO)
			.toList();
	}

	@Transactional(rollbackFor = Exception.class)
	public HotSymbolItem addHotSymbol(AddHotSymbolParams params) {
		if (params == null || !StringUtils.hasText(params.getSymbol())) {
			throw new ServiceException("热门品种代码不能为空");
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		String symbol = params.getSymbol().trim();

		Long existingCount = hotSymbolMapper.selectCount(new LambdaQueryWrapper<HotSymbolEntity>()
			.eq(HotSymbolEntity::getTenantId, tenantId)
			.eq(HotSymbolEntity::getIsDeleted, 0)
			.eq(HotSymbolEntity::getSymbol, symbol));
		if (existingCount != null && existingCount > 0) {
			throw new ServiceException("热门品种已存在: " + symbol);
		}

		Long currentCount = hotSymbolMapper.selectCount(new LambdaQueryWrapper<HotSymbolEntity>()
			.eq(HotSymbolEntity::getTenantId, tenantId)
			.eq(HotSymbolEntity::getIsDeleted, 0));

		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		HotSymbolEntity entity = new HotSymbolEntity();
		entity.setTenantId(tenantId);
		entity.setSymbol(symbol);
		entity.setAlias(StringUtils.hasText(params.getAlias()) ? params.getAlias().trim() : null);
		entity.setSymbolGroupName(StringUtils.hasText(params.getSymbolGroupName()) ? params.getSymbolGroupName().trim() : null);
		entity.setSortOrder(currentCount != null ? currentCount.intValue() + 1 : 1);
		entity.setCreateUser(userId);
		entity.setCreateTime(now);
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);
		entity.setIsDeleted(0);
		hotSymbolMapper.insert(entity);
		return toItemDTO(entity);
	}

	@Transactional(rollbackFor = Exception.class)
	public void sortHotSymbols(List<String> ids) {
		String tenantId = ParityJsonSupport.requireTenantId();
		if (ids == null || ids.isEmpty()) {
			return;
		}
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		for (int i = 0; i < ids.size(); i++) {
			Long id = ParityJsonSupport.parseId(ids.get(i), "ids[" + i + "]");
			HotSymbolEntity entity = hotSymbolMapper.selectOne(new LambdaQueryWrapper<HotSymbolEntity>()
				.eq(HotSymbolEntity::getId, id)
				.eq(HotSymbolEntity::getTenantId, tenantId)
				.eq(HotSymbolEntity::getIsDeleted, 0));
			if (entity != null) {
				entity.setSortOrder(i + 1);
				entity.setUpdateUser(userId);
				entity.setUpdateTime(now);
				hotSymbolMapper.updateById(entity);
			}
		}
	}

	@Transactional(rollbackFor = Exception.class)
	public void removeHotSymbol(String idStr) {
		String tenantId = ParityJsonSupport.requireTenantId();
		Long id = ParityJsonSupport.parseId(idStr, "id");
		HotSymbolEntity entity = hotSymbolMapper.selectOne(new LambdaQueryWrapper<HotSymbolEntity>()
			.eq(HotSymbolEntity::getId, id)
			.eq(HotSymbolEntity::getTenantId, tenantId)
			.eq(HotSymbolEntity::getIsDeleted, 0));
		if (entity == null) {
			throw new ServiceException("热门品种记录不存在");
		}
		entity.setIsDeleted(1);
		entity.setUpdateUser(AuthUtil.getUserId());
		entity.setUpdateTime(LocalDateTime.now());
		hotSymbolMapper.updateById(entity);
	}

	public GuestQuoteConfig getGuestConfig() {
		String tenantId = ParityJsonSupport.requireTenantId();
		GuestQuoteConfigEntity entity = guestQuoteConfigMapper.selectOne(new LambdaQueryWrapper<GuestQuoteConfigEntity>()
			.eq(GuestQuoteConfigEntity::getTenantId, tenantId)
			.eq(GuestQuoteConfigEntity::getIsDeleted, 0)
			.last("LIMIT 1"));
		GuestQuoteConfig dto = new GuestQuoteConfig();
		if (entity == null) {
			dto.setAccountGroupPath(DEFAULT_GUEST_GROUP_PATH);
			return dto;
		}
		dto.setAccountGroupPath(StringUtils.hasText(entity.getAccountGroupPath()) ? entity.getAccountGroupPath() : DEFAULT_GUEST_GROUP_PATH);
		dto.setAccountGroupId(entity.getAccountGroupId());
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		dto.setUpdatedBy(entity.getUpdatedBy());
		return dto;
	}

	@Transactional(rollbackFor = Exception.class)
	public GuestQuoteConfig saveGuestConfig(SaveGuestConfigParams params) {
		if (params == null || !StringUtils.hasText(params.getAccountGroupPath())) {
			throw new ServiceException("游客默认行情组路径不能为空");
		}
		String tenantId = ParityJsonSupport.requireTenantId();
		GuestQuoteConfigEntity entity = guestQuoteConfigMapper.selectOne(new LambdaQueryWrapper<GuestQuoteConfigEntity>()
			.eq(GuestQuoteConfigEntity::getTenantId, tenantId)
			.eq(GuestQuoteConfigEntity::getIsDeleted, 0)
			.last("LIMIT 1"));
		LocalDateTime now = LocalDateTime.now();
		Long userId = AuthUtil.getUserId();
		String operator = ParityJsonSupport.resolveOperator();
		boolean isNew = entity == null;
		if (isNew) {
			entity = new GuestQuoteConfigEntity();
			entity.setTenantId(tenantId);
			entity.setCreateUser(userId);
			entity.setCreateTime(now);
			entity.setIsDeleted(0);
		}
		entity.setAccountGroupPath(params.getAccountGroupPath().trim());
		entity.setAccountGroupId(StringUtils.hasText(params.getAccountGroupId()) ? params.getAccountGroupId().trim() : null);
		entity.setUpdatedBy(operator);
		entity.setUpdateUser(userId);
		entity.setUpdateTime(now);
		if (isNew) {
			guestQuoteConfigMapper.insert(entity);
		} else {
			guestQuoteConfigMapper.updateById(entity);
		}
		GuestQuoteConfig dto = new GuestQuoteConfig();
		dto.setAccountGroupPath(entity.getAccountGroupPath());
		dto.setAccountGroupId(entity.getAccountGroupId());
		dto.setUpdatedAt(ParityJsonSupport.formatDateTime(entity.getUpdateTime()));
		dto.setUpdatedBy(entity.getUpdatedBy());
		return dto;
	}

	private HotSymbolItem toItemDTO(HotSymbolEntity entity) {
		HotSymbolItem dto = new HotSymbolItem();
		dto.setId(entity.getId() != null ? String.valueOf(entity.getId()) : null);
		dto.setSymbol(entity.getSymbol());
		dto.setAlias(entity.getAlias());
		dto.setSymbolGroupName(entity.getSymbolGroupName());
		dto.setSortOrder(entity.getSortOrder() != null ? entity.getSortOrder() : 0);
		dto.setCreatedAt(ParityJsonSupport.formatDateTime(entity.getCreateTime()));
		return dto;
	}
}
