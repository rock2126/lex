package org.trade.crm.mapper;

import org.apache.ibatis.annotations.Param;
import org.trade.crm.dto.UserGoogleAuthRecord;

import java.util.Date;
import java.util.List;

public interface UserGoogleAuthMapper {

	List<UserGoogleAuthRecord> selectActiveByUserId(@Param("userId") Long userId);

	int insertDevice(UserGoogleAuthRecord record);

	int softDeleteByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

	int softDeleteAllByUserId(@Param("userId") Long userId);

	int touchLastUsedTime(@Param("id") Long id, @Param("lastUsedTime") Date lastUsedTime);
}
