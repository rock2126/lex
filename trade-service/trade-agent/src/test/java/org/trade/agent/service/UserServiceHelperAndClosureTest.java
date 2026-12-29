package org.trade.agent.service;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.baomidou.mybatisplus.core.MybatisConfiguration;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.BoundSql;
import org.apache.ibatis.mapping.MappedStatement;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.trade.agent.count.AgentClosureRelation;
import org.trade.agent.dto.UsersDTO;
import org.trade.agent.enums.UserTypeEnum;
import org.trade.agent.mapper.CommissionRecordsMapper;
import org.trade.agent.mapper.FundRecordsMapper;
import org.trade.agent.mapper.TradeRecordsMapper;
import org.trade.agent.mapper.UsersClosureMapper;
import org.trade.agent.mapper.WithdrawalRecordMapper;
import org.trade.agent.vo.UsersVO;

import java.io.InputStream;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserServiceHelperAndClosureTest {

	private record HelperFixture(
		UserServiceHelper helper,
		UsersClosureMapper closureMapper,
		FundRecordsMapper fundMapper,
		TradeRecordsMapper tradeMapper,
		CommissionRecordsMapper commissionMapper,
		WithdrawalRecordMapper withdrawalMapper
	) {}

	private static void setField(Object target, String name, Object val) {
		try {
			Field f = target.getClass().getDeclaredField(name);
			f.setAccessible(true);
			f.set(target, val);
		} catch (Exception e) {
			throw new RuntimeException(e);
		}
	}

	private HelperFixture createFixture() {
		UserServiceHelper helper = new UserServiceHelper();
		UsersClosureMapper closureMapper = mock(UsersClosureMapper.class);
		FundRecordsMapper fundMapper = mock(FundRecordsMapper.class);
		TradeRecordsMapper tradeMapper = mock(TradeRecordsMapper.class);
		CommissionRecordsMapper commissionMapper = mock(CommissionRecordsMapper.class);
		WithdrawalRecordMapper withdrawalMapper = mock(WithdrawalRecordMapper.class);
		setField(helper, "agentClosureMapper", closureMapper);
		setField(helper, "agentFundRecordMapper", fundMapper);
		setField(helper, "agentTradeRecordMapper", tradeMapper);
		setField(helper, "agentCommissionMapper", commissionMapper);
		setField(helper, "withdrawalRecordMapper", withdrawalMapper);
		return new HelperFixture(helper, closureMapper, fundMapper, tradeMapper, commissionMapper, withdrawalMapper);
	}

	@Test
	void setUserValueReturnsEarlyOnEmptyOrNullListWithoutTouchingMappers() {
		HelperFixture f = createFixture();
		UsersDTO dto = new UsersDTO();
		dto.setPlatformType(UserTypeEnum.AGENT);

		assertDoesNotThrow(() -> f.helper().setUserValue(Collections.emptyList(), dto));
		assertDoesNotThrow(() -> f.helper().setUserValue(null, dto));
		assertDoesNotThrow(() -> f.helper().setUserValue(List.of(new UsersVO()), dto));

		verifyNoInteractions(f.closureMapper(), f.fundMapper(), f.tradeMapper(), f.commissionMapper(), f.withdrawalMapper());
	}

	@Test
	void setUserValuePopulatesMetricsAndLogsFullStackTraceOnError() {
		HelperFixture f = createFixture();
		UsersVO user = new UsersVO();
		user.setId(101L);
		user.setUserUid("U101");
		user.setAgentId(0L);
		user.setMoney(new BigDecimal("12.50"));

		UsersDTO dto = new UsersDTO();
		AgentClosureRelation selfRel = new AgentClosureRelation();
		selfRel.setAncestor(101L);
		selfRel.setDescendant(101L);
		selfRel.setDepth(0L);
		AgentClosureRelation childRel = new AgentClosureRelation();
		childRel.setAncestor(101L);
		childRel.setDescendant(202L);
		childRel.setDepth(1L);

		when(f.closureMapper().getDescendantsByAncestors(List.of(101L))).thenReturn(List.of(selfRel, childRel));
		when(f.commissionMapper().selectCommissionByUserIds(any(), any(), any())).thenReturn(Collections.emptyList());
		when(f.fundMapper().selectFundStatsByUserIds(any(), any())).thenReturn(Collections.emptyList());
		when(f.tradeMapper().selectTradeStatsByUserIds(any(), any())).thenReturn(Collections.emptyList());
		when(f.commissionMapper().getUnsettledCommissionsByAgentIds(any(), any())).thenReturn(Collections.emptyList());
		when(f.commissionMapper().getSubUserCommissionsByAgentIds(any(), any())).thenReturn(Collections.emptyList());
		when(f.commissionMapper().getTotalCommissionByUserIds(any(), any())).thenReturn(Collections.emptyList());
		when(f.withdrawalMapper().getTotalMoneyByUserIds(any(), any())).thenReturn(Collections.emptyList());

		f.helper().setUserValue(List.of(user), dto);
		assertEquals(1, user.getNumberOfCustomers());
		assertEquals(new BigDecimal("12.50"), user.getWalletBalance());
		assertEquals(BigDecimal.ZERO, user.getMoney());

		HelperFixture failing = createFixture();
		when(failing.closureMapper().getDescendantsByAncestors(List.of(101L)))
			.thenThrow(new IllegalStateException("closure failure"));

		Logger logger = (Logger) LoggerFactory.getLogger(UserServiceHelper.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			failing.helper().setUserValue(List.of(user), dto);
			assertEquals(1, appender.list.size());
			ILoggingEvent event = appender.list.get(0);
			assertNotNull(event.getThrowableProxy(), "Exception stack trace must be logged, not swallowed");
			assertEquals("closure failure", event.getThrowableProxy().getMessage());
		} finally {
			logger.detachAppender(appender);
		}
	}

	@Test
	void getDescendantsByAncestorsReturnsEmptyResultSetSqlForEmptyOrNullInput() throws Exception {
		MybatisConfiguration configuration = new MybatisConfiguration();
		String resource = "org/trade/agent/mapper/UsersClosureMapper.xml";
		try (InputStream is = Thread.currentThread().getContextClassLoader().getResourceAsStream(resource)) {
			assertNotNull(is, "UsersClosureMapper.xml must be present on classpath");
			XMLMapperBuilder builder = new XMLMapperBuilder(is, configuration, resource, configuration.getSqlFragments());
			builder.parse();
		}

		MappedStatement ms = configuration.getMappedStatement("org.trade.agent.mapper.UsersClosureMapper.getDescendantsByAncestors");
		assertNotNull(ms);

		for (List<Long> emptyInput : java.util.Arrays.asList(Collections.<Long>emptyList(), null)) {
			Map<String, Object> params = new HashMap<>();
			params.put("agentIds", emptyInput);
			BoundSql boundSql = ms.getBoundSql(params);
			String sql = boundSql.getSql().replaceAll("\\s+", " ").trim();
			assertTrue(sql.contains("WHERE 1 = 0"),
				"Empty/null agentIds must generate an empty-set query, got: " + sql);
			assertFalse(sql.toUpperCase().contains("SELECT NULL AS ANCESTOR"),
				"Empty/null agentIds must not emit a synthetic NULL row: " + sql);
		}

		Map<String, Object> nonEmpty = new HashMap<>();
		nonEmpty.put("agentIds", List.of(101L, 102L));
		BoundSql nonEmptySql = ms.getBoundSql(nonEmpty);
		String sql = nonEmptySql.getSql().replaceAll("\\s+", " ").trim();
		assertTrue(sql.contains("WHERE ancestor IN ( ? , ? )") || sql.contains("WHERE ancestor IN (?, ?)"),
			"Non-empty agentIds must use IN clause, got: " + sql);
	}
}
