package org.trade.websocket.security;

import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springblade.core.plugin.mqtt.service.IMqttProducerService;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.constant.RoleConstant;
import org.trade.websocket.bo.SocketData;
import org.trade.websocket.bo.SocketHeader;
import org.trade.websocket.constant.AppConst;
import org.trade.websocket.controller.ClientInfoController;
import org.trade.websocket.dto.P2PBody;
import org.trade.websocket.enmus.P2PContentType;
import org.trade.websocket.server.handler.WebSocketTextMessageHandler;
import org.trade.websocket.server.service.SocketServiceFactoryForStrategy;
import org.trade.websocket.server.session.Session;
import org.trade.websocket.server.session.SessionManager;
import org.trade.websocket.websocketservice.P2PMessageService;

import java.lang.reflect.Field;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class WebSocketSecurityTest {

	private EmbeddedChannel channel;

	@AfterEach
	void cleanup() {
		if (channel != null) {
			SessionManager.getInstance().removeBySessionId(Session.buildId(channel));
			channel.finishAndReleaseAll();
		}
	}

	@Test
	void clientInfoControllerRequiresAdminRole() {
		PreAuth preAuth = ClientInfoController.class.getAnnotation(PreAuth.class);
		assertNotNull(preAuth, "ClientInfoController must require admin role");
		assertEquals(RoleConstant.HAS_ROLE_ADMIN, preAuth.value());
	}

	@Test
	void nonAdminWsClientCannotSendP2pForceLogout() throws Exception {
		channel = new EmbeddedChannel();
		Session session = Session.buildSession(channel);
		session.setTenantId("000000");
		session.setUserId("2001");
		session.setAuthenticated(true);
		session.setRoleNames("client");
		SessionManager.getInstance().put(session.getId(), session);

		SocketServiceFactoryForStrategy factory = mock(SocketServiceFactoryForStrategy.class);
		WebSocketTextMessageHandler handler = new WebSocketTextMessageHandler();
		Field f = WebSocketTextMessageHandler.class.getDeclaredField("factoryForStrategy");
		f.setAccessible(true);
		f.set(handler, factory);

		SocketHeader header = new SocketHeader("flow-1", AppConst.MESSAGE_ID_P2P, "000000", "2001");
		P2PBody body = new P2PBody("1001", P2PContentType.FORCE_LOGOUT.getId(), null);
		SocketData frame = new SocketData(header, body);
		frame.setChannel(channel);

		handler.handleMessageService(frame);

		verifyNoInteractions(factory);
		TextWebSocketFrame reply = channel.readOutbound();
		assertNotNull(reply);
		assertTrue(reply.text().contains(String.valueOf(org.trade.websocket.bo.ServerRespVO.msg_error)),
			"Expected msg_error code in reply, got: " + reply.text());
		reply.release();

		// Defense-in-depth inside P2PMessageService itself
		P2PMessageService p2pService = new P2PMessageService();
		IMqttProducerService mqtt = mock(IMqttProducerService.class);
		Field mf = P2PMessageService.class.getDeclaredField("mqttSendService");
		mf.setAccessible(true);
		mf.set(p2pService, mqtt);

		p2pService.handle("1", frame);
		verifyNoInteractions(mqtt);
	}
}
