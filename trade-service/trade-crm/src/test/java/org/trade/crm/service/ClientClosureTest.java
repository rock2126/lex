package org.trade.crm.service;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.springblade.core.secure.utils.AuthUtil;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.trade.crm.mapper.ClientClosureMapper;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.trade.crm.service.ClientClosureService.Action.*;

class ClientClosureTest {
	private final ClientClosureMapper mapper = mock(ClientClosureMapper.class);
	private final ClientClosureService service = new ClientClosureService(mapper, null);
	private MockedStatic<AuthUtil> auth;

	@BeforeEach
	void setUp() {
		auth = mockStatic(AuthUtil.class);
		auth.when(AuthUtil::getUserId).thenReturn(25L);
		auth.when(AuthUtil::getTenantId).thenReturn("test");
		auth.when(AuthUtil::getUserRole).thenReturn("ordinary");
		when(mapper.lockClient("test",33,25L)).thenReturn(33L);
		when(mapper.pending("test",33)).thenReturn(null);
	}

	@AfterEach
	void tearDown() {
		auth.close();
	}

	@Test
	void closureIdRetainsNullAndStringPrecision() throws Exception {
		var json = new com.fasterxml.jackson.databind.ObjectMapper();
		json.registerModule(new com.fasterxml.jackson.databind.module.SimpleModule().setSerializerModifier(
			new org.springblade.core.tool.jackson.BladeBeanSerializerModifier()));
		var row = new org.trade.crm.vo.page.ClientPageVO();
		var detail = new org.trade.crm.vo.detail.ClientDetailVO();
		assertTrue(json.readTree(json.writeValueAsString(row)).get("closureId").isNull());
		assertTrue(json.readTree(json.writeValueAsString(detail)).get("closureId").isNull());
		row.setClosureId(9007199254740993L);
		assertEquals("9007199254740993", json.readTree(json.writeValueAsString(row)).get("closureId").textValue());
	}

	@Test
	void deniedActionsDoNotCreateTickets() {
		assertThrows(IllegalArgumentException.class, () -> service.transition(25,REQUEST,null));
		assertThrows(IllegalArgumentException.class, () -> service.transition(34,REQUEST,null));
		when(mapper.blocked(33)).thenReturn(true);
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,REQUEST,null));
		auth.when(AuthUtil::getUserRole).thenReturn("client");
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,REQUEST,null));
		verify(mapper,never()).request(anyLong(),anyString(),anyLong(),anyLong());
	}

	@Test
	void repeatedRequestKeepsItsOriginalDeadlineAndRevocationRequiresCurrentTicket() {
		when(mapper.pending("test",33)).thenReturn(123L);
		assertEquals("123", service.transition(33,REQUEST,null));
		verify(mapper,never()).request(anyLong(),anyString(),anyLong(),anyLong());
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,REVOKE,122L));
		when(mapper.resolve("test",33,123,25,true)).thenReturn(1);
		assertEquals("123", service.transition(33,REVOKE,123L));
		verify(mapper,never()).closeUser(anyString(),anyLong());
	}

	@Test
	void completionRechecksBlockersAndRejectsEarlyOrStaleRequest() {
		when(mapper.pending("test",33)).thenReturn(123L);
		when(mapper.blocked(33)).thenReturn(true,false);
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,COMPLETE,123L));
		verify(mapper,never()).resolve(anyString(),anyLong(),anyLong(),anyLong(),anyBoolean());
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,COMPLETE,123L));
		verify(mapper,never()).closeUser(anyString(),anyLong());
	}

	@Test
	void completionChecksEveryDemoBeforeClosingIdentity() {
		when(mapper.pending("test",33)).thenReturn(123L);
		when(mapper.resolve("test",33,123,25,false)).thenReturn(1);
		when(mapper.lockAccounts(33)).thenReturn(List.of(42L));
		assertThrows(IllegalArgumentException.class, () -> service.transition(33,COMPLETE,123L));
		verify(mapper,never()).closeUser(anyString(),anyLong());
		when(mapper.retireDemo(33)).thenReturn(1);
		when(mapper.closeUser("test",33)).thenReturn(1);
		TransactionSynchronizationManager.initSynchronization();
		try {
			assertEquals("123",service.transition(33,COMPLETE,123L));
			assertEquals(1,TransactionSynchronizationManager.getSynchronizations().size());
		} finally {
			TransactionSynchronizationManager.clearSynchronization();
		}
	}

	@Test
	void databaseClockGuardsBothSidesOfTheSevenDayDeadline() throws Exception {
		var config = new Configuration();
		try (var in = ClientClosureMapper.class.getResourceAsStream("ClientClosureMapper.xml")) {
			new XMLMapperBuilder(in,config,"closure",config.getSqlFragments()).parse();
		}
		var statement = config.getMappedStatement(ClientClosureMapper.class.getName()+".resolve");
		assertTrue(statement.getBoundSql(Map.of("cancel",true)).getSql().contains("deadline > NOW(3)"));
		assertTrue(statement.getBoundSql(Map.of("cancel",false)).getSql().contains("deadline <= NOW(3)"));
	}
}
