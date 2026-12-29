package org.trade.core.parity.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.trade.core.parity.entity.RoutingRuleEntity;

import java.util.List;

public interface RoutingRuleMapper extends BaseMapper<RoutingRuleEntity> {
    @Select("SELECT r.* FROM trade_routing_rule r JOIN blade_user u ON CAST(r.tenant_id AS BINARY)=CAST(u.tenant_id AS BINARY) WHERE u.id=#{id} AND u.is_deleted=0 AND r.enabled=1 AND r.is_deleted=0 ORDER BY r.priority,r.id")
    List<RoutingRuleEntity> forClient(@Param("id") Long id);

    record Gateway(String code, String groups, String symbols) {}

    @Select("""
        SELECT g.code, g.account_group_wildcard, g.symbol_wildcard
        FROM trade_lp_gateway g JOIN market_quote_source q ON CAST(q.code AS BINARY)=CAST(g.code AS BINARY)
        WHERE g.tenant_id=#{tenant} AND g.tenant_id='000000' AND g.id=#{id} AND g.enabled=1
        AND g.is_deleted=0 AND g.trade_context_busy=0 AND g.gateway_type IN ('TRADE','TRADE_QUOTE')
        AND JSON_CONTAINS(g.order_types_json,JSON_QUOTE('MARKET'))
        AND ((g.provider_type='ONEZERO' AND q.quote_source_type='onezero')
          OR (g.provider_type='PRIME_XM' AND q.quote_source_type='primexm'))
        AND q.status='1' AND q.is_deleted=0
        """)
    Gateway gateway(@Param("tenant") String tenant,@Param("id") String id);
}
