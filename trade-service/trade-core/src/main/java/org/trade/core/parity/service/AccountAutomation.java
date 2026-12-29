package org.trade.core.parity.service;

import lombok.RequiredArgsConstructor;

import org.springblade.core.log.exception.ServiceException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.trade.core.entity.AccountEntity;
import org.trade.core.entity.AccountGroupEntity;
import org.trade.core.enums.AccountStatus;
import org.trade.core.enums.MoneyRecordsType;
import org.trade.core.parity.dto.AutomationDTOs.AutomationRule;
import org.trade.core.parity.dto.AutomationDTOs.ConditionNode;
import org.trade.core.parity.entity.AutomationExecutionLogEntity;
import org.trade.core.parity.entity.AutomationRuleEntity;
import org.trade.core.parity.mapper.AutomationExecutionLogMapper;
import org.trade.core.parity.mapper.AutomationRuleMapper;

import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Set;
import java.util.function.Supplier;

@Service
@RequiredArgsConstructor
public class AccountAutomation {
    private final AutomationRuleMapper rules;
    private final AutomationExecutionLogMapper logs;

    static void validate(AutomationRule rule) {
        AutomationRuleParityService.validateRule(rule);
        if (!Set.of(
                        "ACCOUNT_CREATED",
                        "ACCOUNT_BALANCE_CHANGED",
                        "ACCOUNT_DEPOSIT",
                        "ACCOUNT_WITHDRAW")
                .contains(rule.getTriggerEvent()))
            throw new ServiceException("可启用的事件为开户、入金、出金和余额变更");
        if (rule.getAccountGroupWildcard() == null || rule.getAccountGroupWildcard().isBlank())
            throw new ServiceException("请指定账户组范围");
        validateFields(rule.getConditionTree());
        for (var action : rule.getActions()) {
            if (!"CONFIG".equals(action.getType())
                    || !("STATUS".equals(action.getTargetField())
                            || "TRADE_LICENSE".equals(action.getTargetField()))
                    || !("ENABLE".equals(action.getTargetValue())
                            || "DISABLED".equals(action.getTargetValue())))
                throw new ServiceException("仅支持修改账户状态或交易权限，值为 ENABLE 或 DISABLED");
        }
    }

    private static void validateFields(ConditionNode c) {
        if ("GROUP".equals(c.getKind())
                && c.getChildren() != null
                && Set.of("AND", "OR").contains(c.getCombinator())) {
            c.getChildren().forEach(AccountAutomation::validateFields);
        } else if ("LEAF".equals(c.getKind())
                && "balance".equals(c.getField())
                && Set.of("EQ", "NEQ", "GT", "GTE", "LT", "LTE").contains(c.getOperator())) {
            ParityJsonSupport.parseDecimal(c.getValue(), "余额");
        } else if (!"LEAF".equals(c.getKind())
                || !Set.of("accountGroup", "depositCurrency", "accountStatus")
                        .contains(c.getField())
                || !Set.of("EQ", "NEQ", "IN", "NOT_IN", "CONTAINS", "WILDCARD")
                        .contains(c.getOperator())) {
            throw new ServiceException("请检查余额、账户组、入金币种或账户状态条件及运算符");
        }
    }

    private static boolean matches(ConditionNode c, AccountEntity account, String path) {
        if ("GROUP".equals(c.getKind())) {
            return "AND".equals(c.getCombinator())
                    ? c.getChildren().stream().allMatch(n -> matches(n, account, path))
                    : c.getChildren().stream().anyMatch(n -> matches(n, account, path));
        }
        String expected = c.getValue().trim();
        if ("balance".equals(c.getField())) {
            int cmp = account.getMoney().compareTo(ParityJsonSupport.parseDecimal(expected, "余额"));
            return switch (c.getOperator()) {
                case "EQ" -> cmp == 0;
                case "NEQ" -> cmp != 0;
                case "GT" -> cmp > 0;
                case "GTE" -> cmp >= 0;
                case "LT" -> cmp < 0;
                case "LTE" -> cmp <= 0;
                default -> false;
            };
        }
        String actual =
                switch (c.getField()) {
                    case "accountGroup" -> path;
                    case "depositCurrency" -> account.getCurrencyUnit();
                    case "accountStatus" -> account.getStatus().name();
                    default -> null;
                };
        if (actual == null) return false;
        return switch (c.getOperator()) {
            case "EQ" -> actual.equalsIgnoreCase(expected);
            case "NEQ" -> !actual.equalsIgnoreCase(expected);
            case "IN", "NOT_IN" ->
                    "IN".equals(c.getOperator())
                            == Arrays.stream(expected.split(","))
                                    .anyMatch(x -> actual.equalsIgnoreCase(x.trim()));
            case "CONTAINS" -> actual.contains(expected);
            case "WILDCARD" -> OrderRouting.wildcard(expected, actual);
            default -> false;
        };
    }

    private boolean limited(AutomationRuleEntity r, String account, LocalDateTime now) {
        return (r.getCooldownSec() != null
                        && r.getCooldownSec() > 0
                        && rules.successes(r, account, now.minusSeconds(r.getCooldownSec())) > 0)
                || (r.getMaxExecutionsPerAccount() != null
                        && rules.successes(r, account, LocalDateTime.of(1000, 1, 1, 0, 0))
                                >= r.getMaxExecutionsPerAccount());
    }

    // The caller holds the account row lock until the permissions and audit record commit together.
    @Transactional(propagation = Propagation.MANDATORY)
    public void apply(
            AccountEntity account, Supplier<AccountGroupEntity> group, MoneyRecordsType change) {
        String event = change == null ? "ACCOUNT_CREATED" : "ACCOUNT_BALANCE_CHANGED";
        String secondary =
                change == MoneyRecordsType.DEPOSIT || change == MoneyRecordsType.DEPOSIT_SIMULATE
                        ? "ACCOUNT_DEPOSIT"
                        : change == MoneyRecordsType.WITHDRAWAL ? "ACCOUNT_WITHDRAW" : event;
        var active = rules.active(account.getClientId(), event, secondary);
        if (active.isEmpty() || account.getStatus() == AccountStatus.FOLLOW) return;
        AccountGroupEntity g = group.get();
        String path = OrderRouting.groupPath(g);
        for (var r : active) {
            if (!OrderRouting.wildcard(r.getAccountGroupWildcard(), path)) continue;
            var log = new AutomationExecutionLogEntity();
            log.setTenantId(r.getTenantId());
            log.setRuleId(r.getId().toString());
            log.setRuleName(r.getName());
            log.setAccountGroup(path);
            log.setAccountId(account.getId().toString());
            log.setTriggerEvent(r.getTriggerEvent());
            log.setExecutedAt(LocalDateTime.now().withNano(0));
            var rule = AutomationRuleParityService.toDTO(r);
            try {
                validate(rule);
            } catch (ServiceException invalid) {
                log.setMatched(0);
                log.setStatus("FAILED");
                log.setErrorMessage("账户规则配置无效，请检查事件、条件和动作");
                insert(log);
                continue;
            }
            if (!matches(rule.getConditionTree(), account, path)) continue;
            log.setMatched(1);
            if (limited(r, log.getAccountId(), log.getExecutedAt())) {
                log.setStatus("SKIPPED");
                log.setActionSummary("冷却中或达到执行上限");
            } else {
                AccountStatus status = account.getStatus();
                boolean trade = !Boolean.FALSE.equals(account.getIsTrade());
                for (var action : rule.getActions()) {
                    if ("STATUS".equals(action.getTargetField()))
                        status = AccountStatus.valueOf(action.getTargetValue());
                    else trade = "ENABLE".equals(action.getTargetValue());
                }
                if (rules.permissions(
                                account.getId(), account.getClientId(), status.getCode(), trade)
                        != 1) throw new ServiceException("自动化账户权限未保存");
                account.setStatus(status);
                account.setIsTrade(trade);
                log.setActionSummary("状态 " + status.name() + "，交易权限 " + (trade ? "开启" : "关闭"));
                log.setStatus("SUCCESS");
            }
            insert(log);
        }
    }

    private void insert(AutomationExecutionLogEntity log) {
        if (logs.insert(log) != 1) throw new ServiceException("自动化日志未保存");
    }
}
