package org.trade.websocket.server.handler;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import io.netty.buffer.Unpooled;
import io.netty.channel.embedded.EmbeddedChannel;
import io.netty.handler.codec.http.*;
import io.netty.handler.codec.http.websocketx.WebSocketServerProtocolHandler;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.trade.websocket.server.session.Session;
import org.trade.websocket.server.session.SessionManager;

import java.net.SocketException;
import java.nio.channels.ClosedChannelException;
import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

class HandshakeLifecycleTest {
    @Test void onlyCompletedHandshakesBecomeRoutableAndClosingRemovesThem() {
        var channel = new EmbeddedChannel(new HttpServerCodec(), new HttpObjectAggregator(65536),
            new AuthHandler(), new FullHttpRequestHandler("/ws"),
            new WebSocketServerProtocolHandler("/ws"), new WebSocketTextMessageHandler());
        String id = Session.buildId(channel);
        try {
            assertNull(SessionManager.getInstance().findBySessionId(id));
            String upgrade = String.join("\r\n", "GET /ws HTTP/1.1", "Host: localhost",
                "Upgrade: websocket", "Connection: Upgrade", "Sec-WebSocket-Version: 13",
                "Sec-WebSocket-Key: AAECAwQFBgcICQoLDA0ODw==", "Cookie: access-token=visitor", "", "");
            channel.writeInbound(Unpooled.copiedBuffer(upgrade, StandardCharsets.US_ASCII));
            var session = SessionManager.getInstance().findBySessionId(id);
            assertNotNull(session);
            assertFalse(session.isAuthenticated());
            channel.close().syncUninterruptibly();
            assertNull(SessionManager.getInstance().findBySessionId(id));
        } finally {
            channel.finishAndReleaseAll();
        }
    }

    @Test void aRequestThatDoesNotUpgradeNeverRegistersARecipient() {
        var channel = new EmbeddedChannel(new AuthHandler(), new FullHttpRequestHandler("/ws"));
        var request = new DefaultFullHttpRequest(HttpVersion.HTTP_1_1, HttpMethod.GET, "/health");
        request.headers().set("Cookie", "access-token=visitor");
        try {
            channel.writeInbound(request);
            assertEquals(0, request.refCnt());
            assertNull(SessionManager.getInstance().findBySessionId(Session.buildId(channel)));
        } finally {
            channel.finishAndReleaseAll();
        }
    }

    @Test void normalClientDisconnectsAvoidNoisyWarnStacktraces() {
        Logger logger = (Logger) LoggerFactory.getLogger(WebSocketTextMessageHandler.class);
        Level originalLevel = logger.getLevel();
        logger.setLevel(Level.DEBUG);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        try {
            assertTrue(WebSocketTextMessageHandler.isClientDisconnect(new SocketException("Connection reset")));
            assertTrue(WebSocketTextMessageHandler.isClientDisconnect(new ClosedChannelException()));
            assertFalse(WebSocketTextMessageHandler.isClientDisconnect(new IllegalStateException("boom")));

            var resetChannel = new EmbeddedChannel(new WebSocketTextMessageHandler());
            resetChannel.pipeline().fireExceptionCaught(new SocketException("Connection reset"));
            assertFalse(resetChannel.isActive());
            resetChannel.finishAndReleaseAll();

            assertEquals(1, appender.list.size());
            assertEquals(Level.DEBUG, appender.list.get(0).getLevel());
            assertNull(appender.list.get(0).getThrowableProxy());

            appender.list.clear();
            var errorChannel = new EmbeddedChannel(new WebSocketTextMessageHandler());
            errorChannel.pipeline().fireExceptionCaught(new IllegalStateException("unexpected"));
            assertFalse(errorChannel.isActive());
            errorChannel.finishAndReleaseAll();

            assertEquals(1, appender.list.size());
            assertEquals(Level.WARN, appender.list.get(0).getLevel());
            assertNotNull(appender.list.get(0).getThrowableProxy());
        } finally {
            logger.detachAppender(appender);
            logger.setLevel(originalLevel);
        }
    }
}
