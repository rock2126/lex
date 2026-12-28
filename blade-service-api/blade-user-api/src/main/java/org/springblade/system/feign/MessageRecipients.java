package org.springblade.system.feign;

import org.springblade.core.tool.api.R;
import org.springblade.system.entity.MessageRecipient;

import java.util.Arrays;
import java.util.List;

public record MessageRecipients(String scope, String users, String clientGroups, String accounts) {
	public static List<Long> parseIds(String csv) {
		if (csv == null || !csv.matches("[1-9][0-9]{0,18}(?:,[1-9][0-9]{0,18})*+")) {
			return List.of();
		}
		try {
			return Arrays.stream(csv.split(",")).map(Long::valueOf).distinct().toList();
		} catch (NumberFormatException invalidId) {
			return List.of();
		}
	}

	public boolean valid() {
		if (scope == null) return false;
		return switch (scope) {
			case "ALL_USERS" -> users == null && clientGroups == null && accounts == null;
			case "CUSTOMER" -> !parseIds(users).isEmpty() && clientGroups == null && accounts == null;
			case "CLIENT_GROUP" -> users == null && !parseIds(clientGroups).isEmpty() && accounts == null;
			case "ACCOUNT_TYPE" -> users == null && clientGroups == null && !parseIds(accounts).isEmpty();
			default -> false;
		};
	}

	public List<MessageRecipient> resolve(IUserClient client, Long senderId) {
		if (senderId == null || !valid()) return List.of();
		R<List<MessageRecipient>> result = switch (scope) {
			case "ALL_USERS" -> client.userListByType("1", senderId);
			case "CUSTOMER" -> client.userListByUserUid(users, senderId);
			case "CLIENT_GROUP" -> client.userListByClientGroup(clientGroups, senderId);
			case "ACCOUNT_TYPE" -> client.userListByAccountType(accounts, senderId);
			default -> throw new IllegalStateException("Unknown recipient scope");
		};
		if (!R.isSuccess(result) || result.getData() == null) return List.of();
		List<MessageRecipient> recipients = result.getData();
		if (recipients.stream().anyMatch(user -> user == null || user.getId() == null || !senderId.equals(user.getSenderId())
			|| user.getTenantId() == null || user.getTenantId().isBlank())) {
			return List.of();
		}
		return recipients;
	}
}
