package org.springblade.plugin.message.controller;

import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.baomidou.mybatisplus.core.metadata.IPage;
import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;
import io.swagger.v3.oas.annotations.tags.Tag;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import lombok.AllArgsConstructor;
import org.springblade.core.boot.ctrl.BladeController;
import org.springblade.core.mp.support.Condition;
import org.springblade.core.mp.support.Query;
import org.springblade.core.secure.annotation.PreAuth;
import org.springblade.core.secure.utils.AuthUtil;
import org.springblade.core.secure.utils.SecureUtil;
import org.springblade.core.tool.api.R;
import org.springblade.core.tool.utils.Func;
import org.springframework.util.Assert;
import org.springblade.plugin.message.entity.Message;
import org.springblade.plugin.message.entity.MessageLog;
import org.springblade.plugin.message.enums.MessageGradeEnum;
import org.springblade.plugin.message.enums.MessageReadEnum;
import org.springblade.plugin.message.params.MessageParams;
import org.springblade.plugin.message.service.IMessageService;
import org.springblade.plugin.message.vo.TopMessageVO;
import org.springblade.system.cache.UserCache;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;


/**
 * 消息controller
 *
 * @author weikun
 * @since 2021-05-08
 */
@RestController
@AllArgsConstructor
@RequestMapping("/message")
@Tag(name = "消息相关接口")
public class MessageController extends BladeController {

	private final IMessageService messageService;

	/**
	 * 顶部我的消息,查询前十条
	 */
	@GetMapping("/my/topList")
	@ApiOperationSupport(order = 1)
	@Operation(summary = "顶部我的消息,查询前十条", description = "传入message")
	public R<TopMessageVO> topMessageList() {
		return R.data(messageService.selectTopMessage());
	}

	/**
	 * 获取我接收的消息
	 */
	@GetMapping("/my/list")
	@Operation(summary = "获取我接收的消息", description = "传入message")
	public R<IPage<Message>> myMessageList(Message message, Query query) {
		message.setReceiveUser(SecureUtil.getUserId());
		IPage<Message> pages = messageService.selectMessagePage(Condition.getPage(query), message);
		return R.data(pages);
	}

	/**
	 * 获取我发送的消息
	 */
	@GetMapping("/my/sendList")
	@ApiOperationSupport(order = 3)
	@Operation(summary = "获取我发送的消息", description = "传入message")
	public R<IPage<MessageLog>> myMessageSend(MessageLog message, Query query) {
		message.setCreateUser(SecureUtil.getUserId());
		IPage<MessageLog> pages = messageService.selectMessageSendPage(Condition.getPage(query), message);
		return R.data(pages);
	}

	/**
	 * 发送消息详情
	 */
	@GetMapping("/sendDetail")
	@ApiOperationSupport(order = 4)
	@PreAuth("hasAuth() && T(org.springblade.core.tool.utils.StringUtil).isNotBlank(T(org.springblade.core.secure.utils.AuthUtil).getUserRole()) && !hasAnyRole('client', 'agent')")
	@Operation(summary = "发送消息详情", description = "传入messageLog")
	public R<MessageLog> sendDetail(Long id) {
		MessageLog detail = messageService.getSendDetail(id);
		return R.data(detail);
	}

	/**
	 * 接收消息详情
	 */
	@GetMapping("/detail")
	@Operation(summary = "接收消息详情", description = "传入message")
	public R<Message> detail(Message message) {
		Long userId = AuthUtil.getUserId();
		Assert.isTrue(userId != null && userId > 0, "未授权");
		message.setReceiveUser(userId);
		Message detail = messageService.getOne(Condition.getQueryWrapper(message).eq("receive_user", userId));
		Assert.notNull(detail, "消息不存在或无权访问");
		//查询过详情默认已读
		if (MessageReadEnum.UNREAD.equals(detail.getIsRead())) {
			detail.setIsRead(MessageReadEnum.READ);
			messageService.updateById(detail);
		}
		return R.data(detail);
	}

	/**
	 * 发送消息
	 */
	@PostMapping("/save")
	@ApiOperationSupport(order = 6)
	@PreAuth("hasAuth() && T(org.springblade.core.tool.utils.StringUtil).isNotBlank(T(org.springblade.core.secure.utils.AuthUtil).getUserRole()) && !hasAnyRole('client', 'agent')")
	@Operation(summary = "发送消息", description = "传入message")
	public R save(@Valid @RequestBody MessageParams messageParams) {
		messageParams.setGrade(MessageGradeEnum.ORDINARY);
		boolean result = messageService.sendMessage(messageParams);
		return R.status(result);
	}

	/**
	 * 全部标记为已读
	 */
	@PostMapping("/readAll")
	@ApiOperationSupport(order = 7)
	@Operation(summary = "全部标记为已读")
	public R messageRead() {
		LambdaUpdateWrapper<Message> updateWrapper = new LambdaUpdateWrapper<Message>().set(Message::getIsRead, MessageReadEnum.READ)
			.eq(Message::getReceiveUser, SecureUtil.getUserId())
			.eq(Message::getIsRead, MessageReadEnum.UNREAD);
		boolean result = messageService.update(updateWrapper);
		return R.status(result);
	}

	/**
	 * 获取未读消息数量
	 */
	@PostMapping("/unReadSize")
	@ApiOperationSupport(order = 8)
	@Operation(summary = "获取未读消息数量")
	public R unReadSize() {
		return R.data(messageService.unReadSize(SecureUtil.getUserId()));
	}

	/**
	 * 删除发送消息
	 */
	@PostMapping("/remove")
	@ApiOperationSupport(order = 9)
	@PreAuth("hasAuth() && T(org.springblade.core.tool.utils.StringUtil).isNotBlank(T(org.springblade.core.secure.utils.AuthUtil).getUserRole()) && !hasAnyRole('client', 'agent')")
	@Operation(summary = "逻辑删除消息", description = "传入ids")
	public R remove(@Parameter(description = "主键集合", required = true) @RequestParam String ids) {
		return R.status(messageService.deleteLogic(Func.toLongList(ids)));
	}
}
