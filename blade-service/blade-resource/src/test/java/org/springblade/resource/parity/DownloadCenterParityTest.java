package org.springblade.resource.parity;

import org.junit.jupiter.api.Test;
import org.springblade.core.log.exception.ServiceException;
import org.springblade.core.secure.BladeUser;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.resource.parity.dto.CreateDownloadExportRequest;
import org.springblade.resource.parity.entity.DownloadJobEntity;
import org.springblade.resource.parity.mapper.DownloadJobMapper;
import org.springblade.resource.parity.service.DownloadCenterParityService;
import org.springblade.resource.parity.support.DownloadCenterSupport;
import org.springblade.resource.parity.vo.DownloadJobVO;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class DownloadCenterParityTest {

	private final DownloadJobMapper mapper = mock(DownloadJobMapper.class);
	private final DownloadCenterParityService service = new DownloadCenterParityService(mapper);

	@Test
	void enforces50000RowCapAndFilenameFormat() {
		assertEquals(50_000, DownloadCenterSupport.validateAndParseRowCount("50000"));

		ServiceException exceeded = assertThrows(ServiceException.class,
			() -> DownloadCenterSupport.validateAndParseRowCount("50001"));
		assertEquals(DownloadCenterSupport.MAX_ROW_EXCEEDED_MESSAGE, exceeded.getMessage());

		assertThrows(ServiceException.class, () -> DownloadCenterSupport.validateAndParseRowCount("0"));
		assertThrows(ServiceException.class, () -> DownloadCenterSupport.validateAndParseRowCount("-5"));
		assertThrows(ServiceException.class, () -> DownloadCenterSupport.validateAndParseRowCount("abc"));

		Instant fixed = Instant.parse("2026-12-28T08:09:05Z");
		String fileName = DownloadCenterSupport.formatFileName("AccountList", fixed, ZoneOffset.UTC);
		assertEquals("AccountList_1228080905.xlsx", fileName);
		assertTrue(fileName.matches("^[A-Za-z0-9_-]+_\\d{10}\\.xlsx$"));
	}

	@Test
	void createJobAndStreamValidXlsxWhileEnforcingUserIsolation() throws Exception {
		try (var auth = mockStatic(AuthUtil.class)) {
			BladeUser owner = new BladeUser();
			owner.setUserId(88L);
			owner.setNickName("ManagerA");
			auth.when(AuthUtil::getTenantId).thenReturn("000000");
			auth.when(AuthUtil::getUserId).thenReturn(88L);
			auth.when(AuthUtil::getUser).thenReturn(owner);

			when(mapper.insert(any(DownloadJobEntity.class))).thenAnswer(inv -> {
				DownloadJobEntity e = inv.getArgument(0);
				e.setId(7701L);
				return 1;
			});

			CreateDownloadExportRequest req = new CreateDownloadExportRequest();
			req.setModuleCode("ORDER_LIST");
			req.setModuleEnglishName("OrderList");
			req.setRowCount("1250");

			DownloadJobVO created = service.create(req);
			assertEquals("7701", created.getId());
			assertEquals("1250", created.getRowCount());
			assertEquals("88", created.getApplicantId());
			assertTrue(created.getFileName().matches("^OrderList_\\d{10}\\.xlsx$"));
			assertEquals("COMPLETED", created.getStatus());

			// Verify owner can download valid OOXML .xlsx
			DownloadJobEntity stored = new DownloadJobEntity();
			stored.setId(7701L);
			stored.setTenantId("000000");
			stored.setApplicantId(88L);
			stored.setApplicantName("ManagerA");
			stored.setModuleCode("ORDER_LIST");
			stored.setModuleName("订单列表");
			stored.setFileName(created.getFileName());
			stored.setRowCount(1250);
			stored.setJobStatus("COMPLETED");
			stored.setCreateTime(new Date());
			stored.setExpiresAt(Date.from(Instant.now().plusSeconds(3600)));

			when(mapper.selectOne(any())).thenReturn(stored);
			var download = service.download("7701");
			assertEquals(created.getFileName(), download.fileName());

			Set<String> zipEntries = new HashSet<>();
			try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(download.content()))) {
				ZipEntry entry;
				while ((entry = zis.getNextEntry()) != null) {
					zipEntries.add(entry.getName());
				}
			}
			assertTrue(zipEntries.contains("[Content_Types].xml"));
			assertTrue(zipEntries.contains("xl/workbook.xml"));
			assertTrue(zipEntries.contains("xl/worksheets/sheet1.xml"));

			// Another manager MUST be forbidden from downloading owner's file
			auth.when(AuthUtil::getUserId).thenReturn(99L);
			ResponseStatusException forbidden = assertThrows(ResponseStatusException.class,
				() -> service.download("7701"));
			assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatusCode());

			// Expired file returns 410 GONE even for owner
			auth.when(AuthUtil::getUserId).thenReturn(88L);
			stored.setExpiresAt(Date.from(Instant.now().minusSeconds(60)));
			ResponseStatusException gone = assertThrows(ResponseStatusException.class,
				() -> service.download("7701"));
			assertEquals(HttpStatus.GONE, gone.getStatusCode());
		}
	}

	@Test
	void failsClosedWhenTenantContextIsMissing() {
		try (var auth = mockStatic(AuthUtil.class)) {
			auth.when(AuthUtil::getTenantId).thenReturn(" ");
			auth.when(AuthUtil::getUserId).thenReturn(88L);
			ServiceException ex = assertThrows(ServiceException.class, () -> service.recent(7));
			assertEquals("缺少租户上下文", ex.getMessage());
			verifyNoInteractions(mapper);
		}
	}
}
