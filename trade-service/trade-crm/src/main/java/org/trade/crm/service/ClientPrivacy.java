package org.trade.crm.service;

import org.springblade.system.entity.User;
import org.trade.crm.entity.ClientEntity;
import org.trade.crm.vo.BankCardVO;
import org.trade.crm.vo.KycAuthVO;
import org.trade.crm.vo.detail.ClientDetailVO;
import org.trade.crm.vo.page.ClientPageVO;

import java.util.List;

public final class ClientPrivacy {
	private ClientPrivacy() {}

	public static void mask(ClientPageVO row) {
		mask(row, row.getUserInfo());
		row.setAddress(null);
		row.setRemark(null);
		if (row.getProfile() != null) row.getProfile().setWechat(null);
		if (row.getAccountList() != null) row.getAccountList().forEach(account -> account.setRemark(null));
		row.setKycAuth(kycSummary(row.getKycAuth()));
		row.setBankCardAuth(cardSummary(row.getBankCardAuth()));
	}

	public static void mask(ClientDetailVO detail) {
		mask(detail, detail.getUserInfo());
		detail.setKycAuth(kycSummary(detail.getKycAuth()));
		detail.setBankCardAuth(cardSummary(detail.getBankCardAuth()));
	}

	private static void mask(ClientEntity client, User user) {
		client.setBizToken(null);
		client.setIdentificationCode(null);
		if (user == null) return;
		user.setGoogleSecretKey(null);
		user.setPassword(null);
		user.setRoleId(null);
		user.setDeptId(null);
		user.setPostId(null);
		user.setPhone(phone(user.getPhone()));
		user.setEmail(email(user.getEmail()));
		user.setLastLoginIp(ip(user.getLastLoginIp()));
	}

	private static List<KycAuthVO> kycSummary(List<KycAuthVO> rows) {
		if (rows == null) return List.of();
		return rows.stream().map(row -> {
			KycAuthVO summary = new KycAuthVO();
			summary.setFirstName(row.getFirstName());
			summary.setLastName(row.getLastName());
			summary.setStatus(row.getStatus());
			return summary;
		}).toList();
	}

	private static List<BankCardVO> cardSummary(List<BankCardVO> rows) {
		if (rows == null) return List.of();
		return rows.stream().map(row -> {
			BankCardVO summary = new BankCardVO();
			summary.setStatus(row.getStatus());
			return summary;
		}).toList();
	}

	public static String phone(String value) {
		if (value == null || value.isBlank()) return null;
		if (value.length() < 7) return "****";
		return value.substring(0, 3) + "*".repeat(Math.max(1, value.length() - 7)) + value.substring(value.length() - 4);
	}

	public static String email(String value) {
		if (value == null || value.isBlank()) return null;
		int at = value.indexOf('@');
		if (at < 1 || at != value.lastIndexOf('@')) return "****";
		String local = at < 3 ? "**" : value.substring(0, 1) + "*".repeat(at - 2) + value.charAt(at - 1);
		return local + value.substring(at);
	}

	static String ip(String value) {
		if (value == null || value.isBlank()) return null;
		if (value.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) {
			return value.substring(0, value.indexOf('.', value.indexOf('.') + 1)) + ".*.*";
		}
		if (value.matches("[0-9a-fA-F:]+") && value.indexOf(':') != value.lastIndexOf(':')) {
			String[] groups = value.split(":", -1);
			String first = groups[0].isEmpty() ? "0" : groups[0];
			String second = groups[1].isEmpty() ? "0" : groups[1];
			return first + ":" + second + ":****:****:****:****";
		}
		return "****";
	}
}
