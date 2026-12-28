package org.springblade.system.parity;

import com.baomidou.mybatisplus.core.MybatisConfiguration;
import com.baomidou.mybatisplus.core.MybatisSqlSessionFactoryBuilder;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Validation;
import org.apache.ibatis.datasource.unpooled.UnpooledDataSource;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.system.parity.dto.IntegrationSettings.*;
import org.springblade.system.parity.dto.ManagerApiKeyRequest;
import org.springblade.system.parity.service.ManagerApiKeyParityService;
import org.springblade.system.parity.mapper.IntegrationSettingMapper;
import org.springblade.system.parity.mapper.ManagerApiKeyMapper;
import org.springblade.system.parity.service.IntegrationSettingService;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class IntegrationSettingTest {
	private static final Node NODE = new Node("primary", "wss://node.example.test/ws", 50, true);
	private final IntegrationSettingService settings = new IntegrationSettingService(
		mock(IntegrationSettingMapper.class), mock(ManagerApiKeyMapper.class), new ObjectMapper());

	@Test
	void rejectsUnsafeAddressesAndImpossibleStates() {
		for (String url : List.of("file:///tmp", "wss://user:pass@example.test", "https://a.test?secret=stored")) {
			Node node = new Node("invalid", url, 10, true);
			assertThrows(ServiceException.class, () -> settings.saveCluster(cluster(true, node)));
		}
		assertThrows(ServiceException.class, () -> settings.saveCluster(cluster(true, NODE, NODE)));
		assertEquals("节点名称和地址不能重复", assertThrows(ServiceException.class, () -> settings.saveCluster(cluster(true, NODE,
			new Node("alias", "wss://NODE.example.test:443/ws", 1, true)))).getMessage());
		assertThrows(ServiceException.class, () -> settings.saveCluster(cluster(true, new Node("one", NODE.url(), 1, false))));
		assertThrows(ServiceException.class, () -> settings.saveBroker(new Save<>(null, 0,
			new Broker("broker", "1", true, false, true, null, null, null, null, null, null, null))));
	}

	private static Save<Cluster> cluster(boolean enabled, Node... nodes) {
		return new Save<>(null, 0, new Cluster("east", "sg", enabled, List.of(nodes)));
	}

	private static Personalization preferences(String name, int charts) {
		return new Personalization(name, "#004477", null, null, null, null, null, null, null,
			null, null, List.of(), new Charts(Collections.nCopies(charts, new Chart("ABC", Period.H1)),
				List.of(), List.of()), new Documents("risk", null, null));
	}

	@Test
	void validatesNestedChartAndNodeLimits() {
		try (var factory = Validation.buildDefaultValidatorFactory()) {
			var validator = factory.getValidator();
			assertTrue(validator.validate(new Save<>(null, 0, preferences("ok", 7))).isEmpty());
			assertFalse(validator.validate(new Save<>(null, 0, preferences("bad", 8))).isEmpty());
			assertFalse(validator.validate(cluster(true, new Node("invalid", NODE.url(), 0, true))).isEmpty());
		}
	}

	@Test
	@EnabledIfEnvironmentVariable(named = "LEX_CRM_TEST_MYSQL_PORT", matches = "[0-9]+")
	void mysqlIsolatesTenantsAndRevisions() {
		String url = "jdbc:mysql://127.0.0.1:" + System.getenv("LEX_CRM_TEST_MYSQL_PORT") + "/bladex";
		var db = new UnpooledDataSource("com.mysql.cj.jdbc.Driver", url, "fixture", System.getenv("LEX_CRM_TEST_MYSQL_PASSWORD"));
		var config = new MybatisConfiguration(new Environment("test", new JdbcTransactionFactory(), db));
		config.addMapper(IntegrationSettingMapper.class);
		config.addMapper(ManagerApiKeyMapper.class);
		try (var session = new MybatisSqlSessionFactoryBuilder().build(config).openSession(false);
			 var auth = mockStatic(AuthUtil.class)) {
			var service = new IntegrationSettingService(session.getMapper(IntegrationSettingMapper.class),
				session.getMapper(ManagerApiKeyMapper.class), new ObjectMapper());
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			auth.when(AuthUtil::getUserId).thenReturn(10L);
			var api = new ManagerApiKeyParityService(session.getMapper(ManagerApiKeyMapper.class));
			ManagerApiKeyRequest key = new ManagerApiKeyRequest();
			key.setName("integration key");
			key.setType("MANAGER");
			key.setAccountGroupScope("*");
			key.setSymbolGroupScope("*");
			key.setAllowTradeRequest(true);
			String keyId = api.create(key).getRecord().getId();
			assertEquals(keyId, service.managerKeys().get(0).id());
			var broker = new Broker("broker", keyId, true, true, true, null, null, null, null, null, null, null);
			var added = service.saveBroker(new Save<>(null, 0, broker));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-b");
			assertThrows(ServiceException.class, () -> service.saveBroker(new Save<>(null, 0, broker)));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			key.setId(keyId);
			key.setAllowTradeRequest(false);
			api.update(key);
			var disabled = service.brokers().get(0);
			assertFalse(disabled.value().enabled());
			assertFalse(disabled.value().trading());
			assertFalse(disabled.value().copyTrading());
			assertTrue(disabled.revision() > added.revision());
			assertThrows(ServiceException.class, () -> service.saveBroker(new Save<>(added.id(), disabled.revision(), broker)));
			var readonly = new Broker("broker", keyId, true, false, false, null, null, null, null, null, null, null);
			service.saveBroker(new Save<>(added.id(), disabled.revision(), readonly));
			api.toggleStatus(keyId, "DISABLED");
			assertFalse(service.brokers().get(0).value().enabled());
			assertTrue(service.managerKeys().isEmpty());
			var created = service.saveCluster(cluster(true, NODE));
			assertEquals(created.value(), service.clusters().get(0).value());
			var target = new Target(created.id(), created.revision());
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-b");
			assertTrue(service.clusters().isEmpty());
			assertThrows(ServiceException.class, () -> service.remove(Kind.CLUSTER, target));
			auth.when(AuthUtil::getTenantId).thenReturn("tenant-a");
			assertThrows(ServiceException.class, () -> service.remove(Kind.BROKER, target));
			var next = service.saveCluster(new Save<>(created.id(), 1, cluster(false, NODE).value()));
			assertThrows(ServiceException.class, () -> service.remove(Kind.CLUSTER, target));
			assertTrue(service.remove(Kind.CLUSTER, new Target(next.id(), next.revision())));
			assertTrue(service.clusters().isEmpty());
			assertNotNull(service.saveCluster(cluster(true, NODE)));
			var draft = service.savePersonalization(new Save<>(null, 0, preferences("first", 0)));
			var publish = new Target(draft.id(), draft.revision());
			service.publish(publish);
			service.savePersonalization(new Save<>(draft.id(), 1, preferences("second", 0)));
			assertThrows(ServiceException.class, () -> service.publish(publish));
			assertEquals("first", service.personalization().published().value().name());
			assertEquals("second", service.personalization().draft().value().name());
			session.rollback();
		}
	}
}
