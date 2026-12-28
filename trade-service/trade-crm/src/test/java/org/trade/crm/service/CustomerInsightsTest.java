package org.trade.crm.service;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.trade.crm.api.CustomerInsightsController;
import org.trade.crm.mapper.CustomerInsightsMapper;
import org.trade.crm.vo.CustomerInsights;

import java.io.InputStream;
import java.time.LocalDate;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CustomerInsightsTest {
	private final CustomerInsightsMapper mapper = mock(CustomerInsightsMapper.class);
	private final CustomerInsightsService service = new CustomerInsightsService(mapper);
	private final LocalDate end = LocalDate.now().minusDays(1);

	@Test
	void restrictedRoleUsesTenantAndOwnScopeForAllMetrics() {
		try (MockedStatic<AuthUtil> auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getUserId).thenReturn(21L);
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-test");
			auth.when(AuthUtil::getUserRole).thenReturn("ordinary,admin");
			var scope = new CustomerInsightsMapper.Scope("tenant-test",21L);
			var overview = new CustomerInsights.Overview();
			when(mapper.overview(eq(scope), any())).thenReturn(overview);
			assertSame(overview,service.insights(end, end).overview());
			verify(mapper).distribution(scope, true);
			verify(mapper).distribution(scope, false);
			verify(mapper).trend(scope, end, end.plusDays(1));
		}
	}

	@Test
	void rejectInvalidDatesOrMissingPrincipal() {
		try (MockedStatic<AuthUtil> ignored = mockStatic(AuthUtil.class)) {
			assertThrows(IllegalArgumentException.class, () -> service.insights(end.minusDays(366),end));
			assertThrows(IllegalArgumentException.class, () -> service.insights(end.plusDays(1),end));
			assertThrows(IllegalArgumentException.class, () -> service.insights(end,end));
			verifyNoInteractions(mapper);
		}
	}

	@Test
	void mapperBindsScopeAndRangeAndControllerRequiresListPermission() throws Exception {
		var method = CustomerInsightsController.class.getMethod("insights",LocalDate.class,LocalDate.class);
		assertEquals("hasPermission('crm:client:list')",method.getAnnotation(PreAuth.class).value());
		var cfg = new Configuration();
		try (InputStream in = CustomerInsightsMapper.class.getResourceAsStream("CustomerInsightsMapper.xml")) {
			new XMLMapperBuilder(in,cfg,"insights",cfg.getSqlFragments()).parse();
		}
		for (String query : new String[]{"trend", "overview", "distribution"}) {
			var bound = cfg.getMappedStatement(CustomerInsightsMapper.class.getName()+"."+query)
				.getBoundSql(Map.of("scope",new CustomerInsightsMapper.Scope("scope-test",101L),"language",true));
			assertTrue(bound.getSql().contains("u.tenant_id = ?"));
			assertTrue(bound.getSql().contains("mgr.id = ?"));
			assertFalse(bound.getSql().contains("scope-test"));
		}
	}
}
