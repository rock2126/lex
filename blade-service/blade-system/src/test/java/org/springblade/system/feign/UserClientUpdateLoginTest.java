package org.springblade.system.feign;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import net.dreamlu.mica.ip2region.core.Ip2regionSearcher;
import net.dreamlu.mica.ip2region.core.IpInfo;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.jackson.BladeBeanSerializerModifier;
import org.springblade.system.entity.User;
import org.springblade.system.service.IUserService;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserClientUpdateLoginTest {

	@Test
	void returnsBooleanDataDeserializableThroughBladeNullModifier() throws Exception {
		IUserService userService = mock(IUserService.class);
		Ip2regionSearcher searcher = mock(Ip2regionSearcher.class);
		IpInfo ipInfo = new IpInfo();
		ipInfo.setCountry("China");
		ipInfo.setProvince("Beijing");
		when(searcher.memorySearch("203.0.113.10")).thenReturn(ipInfo);
		when(userService.updateById(any(User.class))).thenReturn(true);

		UserClient client = new UserClient(userService, searcher);
		R<Boolean> result = client.updateUserLogin(1001L, "203.0.113.10");

		assertTrue(result.isSuccess());
		assertEquals(Boolean.TRUE, result.getData());

		// Reproduce BladeX MappingApiJackson2HttpMessageConverter null-to-empty serialization and Feign R<Boolean> decoding
		ObjectMapper serverMapper = new ObjectMapper();
		serverMapper.setSerializerFactory(serverMapper.getSerializerFactory().withSerializerModifier(new BladeBeanSerializerModifier()));
		String json = serverMapper.writeValueAsString(result);

		ObjectMapper feignDecoderMapper = new ObjectMapper();
		R<Boolean> decoded = feignDecoderMapper.readValue(json, new TypeReference<>() {});
		assertTrue(decoded.isSuccess());
		assertEquals(Boolean.TRUE, decoded.getData());

		ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
		verify(userService).updateById(captor.capture());
		assertEquals(1001L, captor.getValue().getId());
		assertEquals("203.0.113.10", captor.getValue().getLastLoginIp());
		assertNotNull(captor.getValue().getLastLoginTime());
		assertEquals(ipInfo.getAddressAndIsp(), captor.getValue().getLastLoginAddress());
	}

	@Test
	void handlesNullIpInfoAndBlankIpWithoutNpe() {
		IUserService userService = mock(IUserService.class);
		Ip2regionSearcher searcher = mock(Ip2regionSearcher.class);
		when(searcher.memorySearch("172.36.0.1")).thenReturn(null);
		when(userService.updateById(any(User.class))).thenReturn(false);

		UserClient client = new UserClient(userService, searcher);

		R<Boolean> nullInfoResult = client.updateUserLogin(1002L, "172.36.0.1");
		assertTrue(nullInfoResult.isSuccess());
		assertEquals(Boolean.FALSE, nullInfoResult.getData());

		R<Boolean> blankIpResult = client.updateUserLogin(1003L, "  ");
		assertTrue(blankIpResult.isSuccess());
		assertEquals(Boolean.FALSE, blankIpResult.getData());
		verify(searcher, never()).memorySearch("  ");

		ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
		verify(userService, times(2)).updateById(captor.capture());
		assertNull(captor.getAllValues().get(0).getLastLoginAddress());
		assertNull(captor.getAllValues().get(1).getLastLoginAddress());
	}
}
