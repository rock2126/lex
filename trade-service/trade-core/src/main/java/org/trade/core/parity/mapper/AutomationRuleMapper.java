package org.trade.core.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;
import org.trade.core.parity.entity.AutomationRuleEntity;

import java.time.LocalDateTime;
import java.util.List;

public interface AutomationRuleMapper extends BaseMapper<AutomationRuleEntity> {
    @Select("""
        SELECT r.* FROM trade_automation_rule r JOIN blade_user u ON CAST(u.tenant_id AS BINARY)=CAST(r.tenant_id AS BINARY)
        WHERE u.id=#{client} AND u.is_deleted=0 AND r.enabled=1 AND r.is_deleted=0
        AND r.trigger_event IN (#{event},#{secondary}) ORDER BY r.id
        """)
    List<AutomationRuleEntity> active(@Param("client") Long client, @Param("event") String event,
                                      @Param("secondary") String secondary);

    @Select("""
        SELECT count(*) FROM trade_automation_execution_log WHERE tenant_id=#{r.tenantId}
        AND rule_id=#{r.id} AND account_id=#{account} AND status='SUCCESS' AND executed_at >= #{since}
        """)
    long successes(@Param("r") AutomationRuleEntity rule, @Param("account") String account,
                   @Param("since") LocalDateTime since);

    @Update("""
        UPDATE trade_account SET status=#{status},is_trade=#{trade}
        WHERE id=#{account} AND client_id=#{client} AND is_deleted=0 AND status IN ('0','1')
        """)
    int permissions(@Param("account") Long account, @Param("client") Long client,
                    @Param("status") String status, @Param("trade") boolean trade);
}
