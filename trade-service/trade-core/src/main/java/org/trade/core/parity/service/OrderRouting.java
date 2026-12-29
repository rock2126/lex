package org.trade.core.parity.service;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.baomidou.mybatisplus.core.toolkit.IdWorker;

import lombok.RequiredArgsConstructor;

import org.springblade.core.log.exception.ServiceException;
import org.springframework.stereotype.Service;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.entity.OrdersEntity;
import org.trade.core.enums.TradeDirection;
import org.trade.core.parity.dto.RoutingDTOs.RoutingConditionItem;
import org.trade.core.parity.dto.RoutingDTOs.RoutingRule;
import org.trade.core.parity.entity.RoutingLogEntity;
import org.trade.core.parity.entity.RoutingRuleEntity;
import org.trade.core.parity.mapper.RoutingLogMapper;
import org.trade.core.parity.mapper.RoutingRuleMapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class OrderRouting {
    private static final Set<String> TEXT =
            Set.of("accountId", "depositCurrency", "orderType", "tradeReason");
    private static final Set<String> NUMERIC = Set.of("leverage", "volume", "spreadPoints");
    private final RoutingRuleMapper rules;
    private final RoutingLogMapper logs;

    static void validateActivation(RoutingRule rule) {
        if (rule.getActionType() == null
                || !Set.of("REJECT", "INTERNAL_B_BOOK", "GATEWAY").contains(rule.getActionType())
                || !"MARKET_PRICE".equals(rule.getPriceMode())
                || !Integer.valueOf(0).equals(rule.getDelayMs())
                || rule.getPreprocessing() == null
                || Boolean.TRUE.equals(rule.getPreprocessing().getEnabled())) {
            throw new ServiceException("执行仅支持市价模式、无延迟、无预处理的拒单、内部成交或网关对冲");
        }
        if ("GATEWAY".equals(rule.getActionType())
                && (rule.getTargetGatewayId() == null
                        || !rule.getTargetGatewayId().matches("[1-9][0-9]{0,18}")))
            throw new ServiceException("请选择有效交易网关");
        if (rule.getConditions() == null || rule.getConditions().isEmpty())
            throw new ServiceException("请至少指定一个路由条件");
        for (var c : rule.getConditions()) {
            if (c == null
                    || c.getField() == null
                    || c.getOperator() == null
                    || c.getValue() == null
                    || c.getValue().isBlank()) throw new ServiceException("路由条件不完整");
            String op = c.getOperator();
            if (TEXT.contains(c.getField()) && Set.of("EQ", "NEQ", "IN", "NOT_IN").contains(op))
                continue;
            if (Set.of("accountGroup", "symbol").contains(c.getField()) && "MATCH".equals(op)) {
                if (c.getValue().length() > 512
                        || c.getValue().chars().filter(x -> x == 42).count() > 32
                        || Arrays.stream(c.getValue().split(",", -1))
                                .anyMatch(v -> v.trim().replaceFirst("^!", "").isBlank()))
                    throw new ServiceException("通配符无效");
                continue;
            }
            if (NUMERIC.contains(c.getField())
                    && Set.of("EQ", "GT", "GTE", "LT", "LTE", "BETWEEN").contains(op)) {
                var lo = ParityJsonSupport.parseDecimal(c.getValue(), "条件值");
                if ("BETWEEN".equals(op)
                        && lo.compareTo(ParityJsonSupport.parseDecimal(c.getValueMax(), "上限")) > 0)
                    throw new ServiceException("上下限顺序错误");
                continue;
            }
            if ("serverTime".equals(c.getField()) && "BETWEEN".equals(op)) {
                try {
                    LocalTime.parse(c.getValue());
                    LocalTime.parse(c.getValueMax());
                } catch (RuntimeException invalid) {
                    throw new ServiceException("时段格式错误");
                }
                continue;
            }
            throw new ServiceException("当前执行器不支持该路由条件");
        }
    }

    private static boolean glob(String pattern, String text) {
        int i = 0, j = 0, star = -1, retry = 0;
        while (j < text.length()) {
            if (i < pattern.length() && pattern.charAt(i) == '*') {
                star = i++;
                retry = j;
            } else if (i < pattern.length() && pattern.charAt(i) == text.charAt(j)) {
                i++;
                j++;
            } else if (star >= 0) {
                i = star + 1;
                j = ++retry;
            } else return false;
        }
        while (i < pattern.length() && pattern.charAt(i) == '*') i++;
        return i == pattern.length();
    }

    static String groupPath(AccountGroupEntity group) {
        String code = group.getGroupCode();
        if (code == null || code.isBlank()) throw new ServiceException("账户组代码缺失");
        if (code.contains("/") || code.contains("\\")) return code.replace('\\', '/');
        return (Boolean.TRUE.equals(group.getIsSimulate()) ? "Demo/" : "Real/") + code;
    }

    static boolean wildcard(String expression, String value) {
        if (expression == null || expression.isBlank() || value == null) return false;
        boolean hit = expression.stripLeading().startsWith("!");
        for (String part : expression.split(",")) {
            String token = part.trim();
            boolean exclude = token.startsWith("!");
            String pattern = (exclude ? token.substring(1) : token).trim().replace('\\', '/');
            if (glob(
                    pattern.toUpperCase(java.util.Locale.ROOT),
                    value.replace('\\', '/').toUpperCase(java.util.Locale.ROOT))) hit = !exclude;
        }
        return hit;
    }

    static boolean matches(RoutingConditionItem c, String actual) {
        if (actual == null) return false;
        String expected = c.getValue().trim();
        String op = c.getOperator();
        if ("MATCH".equals(op)) return wildcard(expected, actual);
        if ("serverTime".equals(c.getField())) {
            LocalTime t = LocalTime.parse(actual),
                    a = LocalTime.parse(expected),
                    b = LocalTime.parse(c.getValueMax());
            return a.isAfter(b) ? !t.isBefore(a) || t.isBefore(b) : !t.isBefore(a) && t.isBefore(b);
        }
        if (TEXT.contains(c.getField())) {
            boolean in =
                    Arrays.stream(expected.split(","))
                            .anyMatch(x -> actual.equalsIgnoreCase(x.trim()));
            return switch (op) {
                case "EQ" -> actual.equalsIgnoreCase(expected);
                case "NEQ" -> !actual.equalsIgnoreCase(expected);
                case "IN" -> in;
                case "NOT_IN" -> !in;
                default -> false;
            };
        }
        var value = new BigDecimal(actual);
        int cmp = value.compareTo(new BigDecimal(expected));
        return switch (op) {
            case "GT" -> cmp > 0;
            case "GTE" -> cmp >= 0;
            case "LT" -> cmp < 0;
            case "LTE" -> cmp <= 0;
            case "EQ" -> cmp == 0;
            case "BETWEEN" -> cmp >= 0 && value.compareTo(new BigDecimal(c.getValueMax().trim())) <= 0;
            default -> false;
        };
    }

    public void apply(OrdersEntity order, AccountGroupEntity group, JSONObject quote, int digits) {
        if (order.getExecuteOrderId() != null) return;
        LocalDateTime now = LocalDateTime.now();
        for (RoutingRuleEntity r : rules.forClient(order.getUserId())) {
            RoutingRule dto = RoutingRuleParityService.toDTO(r);
            validateActivation(dto);
            var checks = dto.getConditions();
            String path = groupPath(group);
            String type =
                    switch (order.getType()) {
                        case MARKET_ORDER ->
                                order.getBuySell() == TradeDirection.BUY ? "buy" : "sell";
                        case LIMIT_BUY_ORDER -> "buylimit";
                        case LIMIT_SELL_ORDER -> "selllimit";
                        case STOP_LOSS_MARKET_BUY_ORDER -> "buystop";
                        case STOP_LOSS_MARKET_SELL_ORDER -> "sellstop";
                        default -> order.getType().name();
                    };
            if (!checks.stream()
                    .allMatch(
                            c ->
                                    matches(
                                            c,
                                            switch (c.getField()) {
                                                case "accountId" ->
                                                        order.getTradeAccountId().toString();
                                                case "accountGroup" -> path;
                                                case "depositCurrency" -> group.getCurrencyUnit();
                                                case "symbol" -> order.getSymbol();
                                                case "volume" ->
                                                        order.getOrderVolume().toPlainString();
                                                case "leverage" ->
                                                        order.getLeverageMultiple() == null
                                                                ? null
                                                                : order.getLeverageMultiple()
                                                                        .toString();
                                                case "tradeReason" ->
                                                        order.getCreateReason().name();
                                                case "orderType" -> type;
                                                case "serverTime" -> now.toLocalTime().toString();
                                                case "spreadPoints" ->
                                                        quote.getBigDecimal("sell")
                                                                .subtract(
                                                                        quote.getBigDecimal("buy"))
                                                                .abs()
                                                                .movePointRight(digits)
                                                                .toPlainString();
                                                default -> null;
                                            }))) continue;
            String action = r.getActionType();
            String source = null;
            String failure = null;
            if ("GATEWAY".equals(action)) {
                var gateway = rules.gateway(r.getTenantId(), r.getTargetGatewayId());
                if (gateway != null
                        && wildcard(gateway.groups(), path)
                        && wildcard(gateway.symbols(), order.getSymbol())) source = gateway.code();
                if (source == null
                        || source.isBlank()
                        || !Boolean.FALSE.equals(group.getIsSimulate()))
                    failure = "交易网关不可用、超出允许范围或模拟账户禁止外部对冲";
            } else if (!"INTERNAL_B_BOOK".equals(action)) failure = "订单被路由规则拒绝";
            if (order.getId() == null) order.setId(IdWorker.getId());
            RoutingLogEntity log = new RoutingLogEntity();
            log.setRuleId(r.getId().toString());
            log.setTenantId(r.getTenantId());
            log.setRuleName(r.getName());
            log.setOrderId(order.getId().toString());
            log.setAccountId(order.getTradeAccountId().toString());
            log.setSymbol(order.getSymbol());
            log.setVolume(order.getOrderVolume());
            log.setOrderType(type);
            log.setMatchedAction(action);
            log.setTargetGatewayName(r.getTargetGatewayName());
            log.setDelayMs(0);
            log.setCreateTime(now);
            log.setStatus(failure == null ? "ROUTED" : "REJECTED");
            log.setReason(failure == null ? "已选择开仓路由，成交结果以成交记录为准" : failure);
            if (logs.insert(log) != 1) throw new ServiceException("路由决策保存失败");
            if (failure != null) throw new ServiceException(failure);
            JSONObject snapshot = JSON.parseObject(order.getConf());
            snapshot.put("executionBook", source == null ? "B" : "A");
            if (source != null) snapshot.put("executionSource", source);
            order.setConf(snapshot.toJSONString());
            return;
        }
    }
}
