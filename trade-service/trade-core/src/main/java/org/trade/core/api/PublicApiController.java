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

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import lombok.AllArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springblade.common.utils.I18nUtil;
import org.springblade.common.utils.OrderByUtil;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.redis.cache.BladeRedis;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.WebUtil;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.core.entity.BagOrderEntity;
import org.trade.core.entity.MoneyRecordsEntity;
import org.trade.core.service.*;

import jakarta.validation.constraints.NotNull;

/**
 * 公开接口 控制器
 *
 * @author trade
 * @since 2024-04-24
 */
@Slf4j
@RestController
@AllArgsConstructor
@RequestMapping("coreApi/public")
@Tag(name = "公开接口接口")
public class PublicApiController extends BladeController {

	private final IOrdersService ordersService;
	private final IBagOrderService bagOrderService;
	private final ISymbolsService symbolsService;
	private final IHolidayService holidayService;
	private final IMoneyRecordsService moneyRecordsService;
	private final BladeRedis bladeRedis;

	/**
	 * 判断品种是否是假期
	 */
	@GetMapping("/symbol/holiday")
	@ApiOperationSupport(order = 20)
	@Operation(summary = "判断品种是否是假期", description = "传入")
	public R<Boolean> holiday(@Parameter(description = "symbol", required = true) @NotNull(message = "{param.not_null}") @RequestParam String symbol) {
		return R.data(holidayService.symbolIsHoliday(symbol));
	}

}
