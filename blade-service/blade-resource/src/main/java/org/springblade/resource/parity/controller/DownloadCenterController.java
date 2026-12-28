package org.springblade.resource.parity.controller;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tenant.annotation.NonDS;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springblade.resource.parity.dto.CreateDownloadExportRequest;
import org.springblade.resource.parity.dto.ResourceIdRequest;
import org.springblade.resource.parity.service.DownloadCenterParityService;
import org.springblade.resource.parity.vo.DownloadJobListVO;
import org.springblade.resource.parity.vo.DownloadJobVO;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.util.List;

@NonDS
@RestController
@RequiredArgsConstructor
@RequestMapping("/download-center")
@Tag(name = "CRM下载中心导出管理")
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
public class DownloadCenterController extends BladeController {

	private static final MediaType XLSX_MEDIA_TYPE =
		MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

	private final DownloadCenterParityService downloadCenterParityService;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "当前管理员的导出任务列表")
	public R<DownloadJobListVO> list(
		@RequestParam(required = false) Integer current,
		@RequestParam(required = false) Integer size,
		@RequestParam(required = false) String fileName,
		@RequestParam(required = false) String applicantId,
		@RequestParam(required = false) String status,
		@RequestParam(required = false) String startTime,
		@RequestParam(required = false) String endTime
	) {
		return R.data(downloadCenterParityService.list(current, size, fileName, status, startTime, endTime));
	}

	@GetMapping("/recent")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "最近 7 天导出任务")
	public R<List<DownloadJobVO>> recent(@RequestParam(required = false, defaultValue = "7") Integer days) {
		return R.data(downloadCenterParityService.recent(days));
	}

	@PostMapping({"/create", "/submit"})
	@ApiOperationSupport(order = 3)
	@Operation(summary = "提交异步导出任务（上限 50000 条）")
	public R<DownloadJobVO> create(@RequestBody CreateDownloadExportRequest payload) {
		return R.data(downloadCenterParityService.create(payload));
	}

	@PostMapping("/retry")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "重试失败的导出任务")
	public R<DownloadJobVO> retry(@RequestBody ResourceIdRequest payload) {
		String id = payload != null ? payload.getId() : null;
		return R.data(downloadCenterParityService.retry(id));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "软删除导出任务记录")
	public R<Boolean> remove(@RequestBody ResourceIdRequest payload) {
		String id = payload != null ? payload.getId() : null;
		return R.data(downloadCenterParityService.remove(id));
	}

	@GetMapping("/download")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "下载导出文件流")
	public ResponseEntity<byte[]> download(@RequestParam String id) {
		DownloadCenterParityService.DownloadPayload file = downloadCenterParityService.download(id);
		HttpHeaders headers = new HttpHeaders();
		headers.setContentType(XLSX_MEDIA_TYPE);
		headers.setCacheControl(CacheControl.noStore().cachePrivate());
		headers.setContentDisposition(ContentDisposition.attachment()
			.filename(file.fileName(), StandardCharsets.UTF_8)
			.build());
		return ResponseEntity.ok()
			.headers(headers)
			.body(file.content());
	}
}
