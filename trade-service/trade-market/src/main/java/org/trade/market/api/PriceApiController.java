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
package org.trade.market.api;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.Operation;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.BladeConstant;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.market.conf.StaticCacheInfo;
import org.trade.market.service.TickArchiveService;
import org.trade.market.service.TickArchiveService.Mutation;
import org.trade.market.service.TickArchiveService.Snapshot;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

@Slf4j
@RestController
@RequiredArgsConstructor
@RequestMapping("marketApi/price")
@Tag(name = "报价数据接口")
public class PriceApiController extends BladeController {
    private final TickArchiveService archive;

    @GetMapping("/symbol")
    @ApiOperationSupport(order = 10)
    @Operation(summary = "查询时间段交易品种价格数据")
    public R<List<String>> symbolPrice(@RequestParam String symbol, @RequestParam Long queryTime) {
        try {
            List<String> rows = archive.read(symbol, queryTime, false).records();
            return R.data(rows.isEmpty() ? null : rows.stream()
                .map(row -> String.join(",", Arrays.copyOf(row.split(",", -1), 7))).toList());
        } catch (IOException failure) {
            return R.fail("无法读取 Tick 归档，请检查文件或重试");
        }
    }

    @GetMapping("/ticks")
    @ApiOperationSupport(order = 20)
    @Operation(summary = "查询指定小时的 Tick 归档和版本")
    public R<Snapshot> ticks(@RequestParam String symbol, @RequestParam Long queryTime) {
        try {
            return R.data(archive.read(symbol, queryTime, canWrite() && StaticCacheInfo.tradeSymbolConfMap.containsKey(symbol)));
        } catch (IOException failure) {
            return R.fail("无法读取 Tick 归档，请检查文件或重试");
        }
    }

    @PostMapping("/ticks")
    @PreAuth(RoleConstant.HAS_ROLE_ADMIN)
    @ApiOperationSupport(order = 30)
    @Operation(summary = "更新指定小时的 Tick 归档")
    public R<Integer> mutate(@RequestBody Mutation request) {
        if (!canWrite()) return R.fail(403, "仅平台管理员可修改 Tick 归档");
        if (request.symbol() == null || !StaticCacheInfo.tradeSymbolConfMap.containsKey(request.symbol())) {
            return R.fail("交易品种未配置或配置尚未同步");
        }
        try {
            int changed = archive.mutate(request);
            log.info("Tick archive updated operator={} symbol={} hour={} action={} count={}",
                AuthUtil.getUserId(), request.symbol(), request.startTime(), request.action(), changed);
            return R.data(changed);
        } catch (IOException failure) {
            log.error("Tick archive write failed operator={} action={} error={}",
                AuthUtil.getUserId(), request.action(), failure.getClass().getSimpleName());
            return R.fail("无法更新 Tick 归档，请重新查询并检查归档文件");
        }
    }

    private static boolean canWrite() {
        Long userId = AuthUtil.getUserId();
        String role = AuthUtil.getUserRole();
        if (userId == null || userId <= 0 || role == null || !BladeConstant.ADMIN_TENANT_ID.equals(AuthUtil.getTenantId())) {
            return false;
        }
        var roles = Arrays.stream(role.split(",")).map(String::trim).toList();
        return !roles.contains("client") && !roles.contains("ordinary")
            && (roles.contains(RoleConstant.ADMIN) || roles.contains(RoleConstant.ADMINISTRATOR));
    }
}
