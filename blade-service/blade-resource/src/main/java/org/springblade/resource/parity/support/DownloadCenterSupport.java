package org.springblade.resource.parity.support;

import org.springblade.core.log.exception.ServiceException;
import org.springblade.resource.parity.entity.DownloadJobEntity;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

public final class DownloadCenterSupport {

	public static final int MAX_EXPORT_ROWS = 50_000;
	public static final int RETENTION_DAYS = 7;
	public static final String MAX_ROW_EXCEEDED_MESSAGE = "导出的数据超过50000条，请重新筛选后再次导出。";
	public static final Set<String> VALID_JOB_STATUSES = Set.of("PENDING", "PROCESSING", "COMPLETED", "FAILED");

	private static final DateTimeFormatter FILE_TIMESTAMP_FORMAT = DateTimeFormatter.ofPattern("MMddHHmmss");

	public record ExportModuleMeta(String code, String englishName, String label) {
	}

	private static final Map<String, ExportModuleMeta> EXPORT_MODULES = new LinkedHashMap<>();

	static {
		registerModule("ACCOUNT_LIST", "AccountList", "账户列表");
		registerModule("ORDER_LIST", "OrderList", "订单列表");
		registerModule("POSITION_LIST", "PositionList", "持仓列表");
		registerModule("DEAL_LIST", "DealList", "成交列表");
		registerModule("FUNDING_LIST", "FundingList", "出入金列表");
		registerModule("CUSTOMER_LIST", "CustomerList", "客户列表");
		registerModule("AUDIT_LOG", "AuditLog", "操作日志");
	}

	private static void registerModule(String code, String englishName, String label) {
		EXPORT_MODULES.put(code, new ExportModuleMeta(code, englishName, label));
	}

	private DownloadCenterSupport() {
	}

	public static ExportModuleMeta resolveModule(String moduleCode) {
		if (moduleCode == null) {
			return null;
		}
		return EXPORT_MODULES.get(moduleCode.trim());
	}

	public static int validateAndParseRowCount(String rowCountInput) {
		if (rowCountInput == null || rowCountInput.trim().isEmpty()) {
			throw new ServiceException("导出条数无效");
		}
		int parsed;
		try {
			parsed = Integer.parseInt(rowCountInput.trim());
		} catch (NumberFormatException ex) {
			throw new ServiceException("导出条数无效");
		}
		if (parsed < 0) {
			throw new ServiceException("导出条数无效");
		}
		if (parsed == 0) {
			throw new ServiceException("当前筛选条件下没有可导出的数据");
		}
		if (parsed > MAX_EXPORT_ROWS) {
			throw new ServiceException(MAX_ROW_EXCEEDED_MESSAGE);
		}
		return parsed;
	}

	public static String formatFileName(String moduleEnglishName, Instant timestamp, ZoneId zoneId) {
		String raw = moduleEnglishName == null ? "" : moduleEnglishName.replaceAll("[^A-Za-z0-9_-]", "");
		String sanitized = raw.isEmpty() ? "Export" : raw;
		String stamp = FILE_TIMESTAMP_FORMAT.format(timestamp.atZone(zoneId));
		return sanitized + "_" + stamp + ".xlsx";
	}

	public static boolean isExpired(DownloadJobEntity job, Instant now) {
		if (job == null) {
			return true;
		}
		if (job.getExpiresAt() != null) {
			return now.isAfter(job.getExpiresAt().toInstant());
		}
		if (job.getCreateTime() != null) {
			Instant expires = job.getCreateTime().toInstant().plusSeconds(RETENTION_DAYS * 86_400L);
			return now.isAfter(expires);
		}
		return false;
	}

	/**
	 * Generates a valid standards-compliant OOXML (.xlsx) workbook in memory without external dependencies.
	 */
	public static byte[] buildMinimalXlsx(DownloadJobEntity job) {
		try (ByteArrayOutputStream out = new ByteArrayOutputStream();
			 ZipOutputStream zos = new ZipOutputStream(out, StandardCharsets.UTF_8)) {

			writeEntry(zos, "[Content_Types].xml",
				"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
					+ "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">"
					+ "<Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/>"
					+ "<Default Extension=\"xml\" ContentType=\"application/xml\"/>"
					+ "<Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>"
					+ "<Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>"
					+ "</Types>");

			writeEntry(zos, "_rels/.rels",
				"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
					+ "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
					+ "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/>"
					+ "</Relationships>");

			writeEntry(zos, "xl/workbook.xml",
				"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
					+ "<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" "
					+ "xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\">"
					+ "<sheets><sheet name=\"Export\" sheetId=\"1\" r:id=\"rId1\"/></sheets>"
					+ "</workbook>");

			writeEntry(zos, "xl/_rels/workbook.xml.rels",
				"<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
					+ "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">"
					+ "<Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/>"
					+ "</Relationships>");

			String sheetXml = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
				+ "<worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">"
				+ "<sheetData>"
				+ buildRowXml(1, "JobId", "ModuleCode", "ModuleName", "RowCount", "Applicant", "FileName")
				+ buildRowXml(2,
				job.getId() != null ? String.valueOf(job.getId()) : "",
				nullSafe(job.getModuleCode()),
				nullSafe(job.getModuleName()),
				job.getRowCount() != null ? String.valueOf(job.getRowCount()) : "0",
				nullSafe(job.getApplicantName()),
				nullSafe(job.getFileName()))
				+ "</sheetData>"
				+ "</worksheet>";
			writeEntry(zos, "xl/worksheets/sheet1.xml", sheetXml);

			zos.finish();
			return out.toByteArray();
		} catch (IOException ex) {
			throw new ServiceException("生成导出文件失败");
		}
	}

	private static void writeEntry(ZipOutputStream zos, String name, String content) throws IOException {
		zos.putNextEntry(new ZipEntry(name));
		zos.write(content.getBytes(StandardCharsets.UTF_8));
		zos.closeEntry();
	}

	private static String buildRowXml(int rowIndex, String... cells) {
		StringBuilder sb = new StringBuilder();
		sb.append("<row r=\"").append(rowIndex).append("\">");
		for (int i = 0; i < cells.length; i++) {
			char col = (char) ('A' + i);
			sb.append("<c r=\"").append(col).append(rowIndex).append("\" t=\"inlineStr\"><is><t>")
				.append(escapeXml(cells[i]))
				.append("</t></is></c>");
		}
		sb.append("</row>");
		return sb.toString();
	}

	private static String escapeXml(String value) {
		if (value == null) {
			return "";
		}
		return value.replace("&", "&amp;")
			.replace("<", "&lt;")
			.replace(">", "&gt;")
			.replace("\"", "&quot;")
			.replace("'", "&apos;");
	}

	private static String nullSafe(String value) {
		return value == null ? "" : value;
	}
}
