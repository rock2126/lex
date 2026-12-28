package org.trade.crm.parity.controller;

import com.baomidou.mybatisplus.core.metadata.IPage;
import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.constant.RoleConstant;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.trade.crm.parity.dto.FeedbackQueryDTO;
import org.trade.crm.parity.dto.FeedbackReplyDTO;
import org.trade.crm.parity.dto.FeedbackStatusDTO;
import org.trade.crm.parity.dto.FeedbackVO;
import org.trade.crm.parity.service.FeedbackParityService;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@PreAuth(RoleConstant.HAS_ROLE_ADMIN)
@RequestMapping("crmApi/feedback")
@Tag(name = "意见反馈管理接口")
public class FeedbackApiController extends BladeController {

	private final FeedbackParityService feedbackParityService;

	@GetMapping("/list")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "分页查询意见反馈")
	public R<IPage<FeedbackVO>> list(FeedbackQueryDTO query) {
		return R.data(feedbackParityService.list(query));
	}

	@GetMapping("/detail")
	@ApiOperationSupport(order = 2)
	@Operation(summary = "查询意见反馈详情")
	public R<FeedbackVO> detail(@RequestParam("id") String id) {
		return R.data(feedbackParityService.detail(id));
	}

	@PostMapping("/reply")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "回复意见反馈")
	public R<FeedbackVO> reply(@RequestBody FeedbackReplyDTO dto) {
		return R.data(feedbackParityService.reply(dto));
	}

	@PostMapping("/status")
	@ApiOperationSupport(order = 4)
	@Operation(summary = "变更意见反馈状态（归档/取消归档）")
	public R<FeedbackVO> status(@RequestBody FeedbackStatusDTO dto) {
		return R.data(feedbackParityService.updateStatus(dto));
	}

	@PostMapping("/archive")
	@ApiOperationSupport(order = 5)
	@Operation(summary = "归档意见反馈")
	public R<FeedbackVO> archive(@RequestBody Map<String, String> body) {
		FeedbackStatusDTO dto = new FeedbackStatusDTO();
		dto.setId(body != null ? body.get("id") : null);
		dto.setStatus(FeedbackParityService.STATUS_ARCHIVED);
		return R.data(feedbackParityService.updateStatus(dto));
	}

	@PostMapping("/remove")
	@ApiOperationSupport(order = 6)
	@Operation(summary = "删除意见反馈")
	public R<Boolean> remove(@RequestBody Map<String, String> body) {
		return R.data(feedbackParityService.delete(body != null ? body.get("id") : null));
	}

	@DeleteMapping("/{id}")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "按 ID 删除意见反馈")
	public R<Boolean> delete(@PathVariable("id") String id) {
		return R.data(feedbackParityService.delete(id));
	}
}
