package org.springblade.core.log.error;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springblade.core.launch.props.BladeProperties;
import org.springblade.core.log.props.BladeRequestLogProperties;
import org.springblade.core.log.publisher.ErrorLogPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.servlet.NoHandlerFoundException;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mockStatic;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RestExceptionTranslatorTest {

	@RestController
	static class TestController {
		@GetMapping("/broken-pipe")
		public String brokenPipe() throws AsyncRequestNotUsableException {
			throw new AsyncRequestNotUsableException("ServletOutputStream failed to write: Broken pipe");
		}

		@GetMapping("/committed-error")
		public void committedError(HttpServletResponse response) throws IOException {
			response.setStatus(200);
			response.getWriter().write("partial");
			response.flushBuffer();
			throw new IllegalStateException("downstream failure after commit");
		}

		@GetMapping("/boom")
		public String boom() {
			throw new IllegalStateException("unexpected failure");
		}

		@GetMapping("/not-found")
		public String notFound() throws NoHandlerFoundException {
			throw new NoHandlerFoundException("GET", "/log/api/list", HttpHeaders.EMPTY);
		}

		@PostMapping(value = "/json", consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
		public Map<String, Object> json(@RequestBody Map<String, Object> body) {
			return body;
		}
	}

	private ListAppender<ILoggingEvent> bladeAppender;
	private ListAppender<ILoggingEvent> restAppender;
	private Logger bladeLogger;
	private Logger restLogger;

	@BeforeEach
	void setUp() {
		bladeLogger = (Logger) LoggerFactory.getLogger(BladeRestExceptionTranslator.class);
		restLogger = (Logger) LoggerFactory.getLogger(RestExceptionTranslator.class);
		bladeAppender = new ListAppender<>();
		restAppender = new ListAppender<>();
		bladeAppender.start();
		restAppender.start();
		bladeLogger.addAppender(bladeAppender);
		restLogger.addAppender(restAppender);
	}

	@AfterEach
	void tearDown() {
		bladeLogger.detachAppender(bladeAppender);
		restLogger.detachAppender(restAppender);
	}

	private MockMvc mvc(boolean prod) {
		BladeProperties bladeProperties = new BladeProperties();
		bladeProperties.setEnvironment(new MockEnvironment().withProperty("blade.env", prod ? "prod" : "dev"));
		BladeRequestLogProperties logProperties = new BladeRequestLogProperties();
		logProperties.setErrorLog(true);
		return MockMvcBuilders.standaloneSetup(new TestController())
			.setControllerAdvice(new RestExceptionTranslator(), new BladeRestExceptionTranslator(bladeProperties, logProperties))
			.build();
	}

	@Test
	void asyncRequestNotUsableReturnsEmptyWithoutErrorLogOrEventPublish() throws Exception {
		try (var publisher = mockStatic(ErrorLogPublisher.class)) {
			MvcResult result = mvc(false).perform(get("/broken-pipe")).andReturn();
			assertEquals("", result.getResponse().getContentAsString());
			publisher.verify(() -> ErrorLogPublisher.publishEvent(any(), anyString()), org.mockito.Mockito.never());
		}
		assertFalse(hasLevel(bladeAppender.list, Level.ERROR));
	}

	@Test
	void committedResponseSkipsErrorBodyWriteWithoutSecondaryFailure() throws Exception {
		try (var publisher = mockStatic(ErrorLogPublisher.class)) {
			MvcResult result = mvc(false).perform(get("/committed-error")).andReturn();
			assertEquals("partial", result.getResponse().getContentAsString());
			assertTrue(result.getResponse().isCommitted());
		}
		assertTrue(hasLevel(bladeAppender.list, Level.ERROR));
		assertTrue(hasLevel(bladeAppender.list, Level.WARN));
	}

	@Test
	void uncommittedThrowableReturns500Json() throws Exception {
		try (var publisher = mockStatic(ErrorLogPublisher.class)) {
			mvc(false).perform(get("/boom"))
				.andExpect(status().isInternalServerError())
				.andExpect(jsonPath("$.code").value(500))
				.andExpect(jsonPath("$.success").value(false))
				.andExpect(jsonPath("$.msg").value("unexpected failure"));
		}
		assertTrue(hasLevel(bladeAppender.list, Level.ERROR));
	}

	@Test
	void client4xxHandlersLogWarnInsteadOfErrorAndPreserveResponse() throws Exception {
		MockMvc mvc = mvc(false);

		mvc.perform(get("/not-found"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value(404))
			.andExpect(jsonPath("$.success").value(false));

		mvc.perform(post("/json").contentType(MediaType.APPLICATION_JSON).content("{bad-json"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value(400))
			.andExpect(jsonPath("$.success").value(false));

		mvc.perform(get("/json"))
			.andExpect(status().isMethodNotAllowed())
			.andExpect(jsonPath("$.code").value(405))
			.andExpect(jsonPath("$.success").value(false));

		mvc.perform(post("/json").contentType(MediaType.TEXT_PLAIN).content("plain"))
			.andExpect(status().isUnsupportedMediaType())
			.andExpect(jsonPath("$.code").value(415))
			.andExpect(jsonPath("$.success").value(false));

		assertFalse(hasLevel(restAppender.list, Level.ERROR));
		assertEquals(4, restAppender.list.stream().filter(e -> e.getLevel() == Level.WARN).count());
	}

	private static boolean hasLevel(List<ILoggingEvent> events, Level level) {
		return events.stream().anyMatch(e -> e.getLevel() == level);
	}
}
