package org.springblade.auth.exception;

import lombok.extern.slf4j.Slf4j;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.api.ResultCode;
import org.springblade.core.tool.utils.Func;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.regex.Pattern;

/**
 * High-priority exception translator for authentication failures in blade-auth.
 * Returns HTTP 400 JSON R.fail(...) instead of falling through to BladeRestExceptionTranslator's HTTP 500 Throwable handler.
 */
@Slf4j
@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice
public class AuthExceptionTranslator {

	private static final Pattern LOG_CONTROL_CHARS = Pattern.compile("[\\p{Cntrl}\\p{Cc}\\u2028\\u2029]+");

	static String sanitizeForLog(String value) {
		if (value == null) {
			return "";
		}
		return LOG_CONTROL_CHARS.matcher(value).replaceAll(" ").trim();
	}

	@ExceptionHandler(AuthenticationException.class)
	@ResponseStatus(HttpStatus.BAD_REQUEST)
	public R<Void> handleAuthenticationException(AuthenticationException ex) {
		String message = Func.isNotBlank(ex.getMessage()) ? ex.getMessage() : ResultCode.UN_AUTHORIZED.getMessage();
		log.warn("Authentication rejected [{}]: {}", ex.getClass().getSimpleName(), sanitizeForLog(message));
		return R.fail(ResultCode.FAILURE, message);
	}

	@ExceptionHandler(AccessDeniedException.class)
	@ResponseStatus(HttpStatus.FORBIDDEN)
	public R<Void> handleAccessDeniedException(AccessDeniedException ex) {
		String message = Func.isNotBlank(ex.getMessage()) ? ex.getMessage() : ResultCode.REQ_REJECT.getMessage();
		log.warn("Access denied [{}]: {}", ex.getClass().getSimpleName(), sanitizeForLog(message));
		return R.fail(ResultCode.REQ_REJECT, message);
	}
}
