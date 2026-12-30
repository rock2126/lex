package org.trade.im;

import static org.trade.im.ImTypes.*;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springblade.core.tool.api.R;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@Tag(name = "客服会话业务资料")
class SupportContextController {
    private final ImIdentity identity;
    private final SupportContext context;

    SupportContextController(ImIdentity identity, SupportContext context) {
        this.identity = identity;
        this.context = context;
    }

    record Share(String id, String clientId) {}

    @Operation(summary = "查询当前用户可关联的入金订单")
    @ApiOperationSupport(order = 1)
    @GetMapping("/user/sessions/{id}/deposits")
    R<List<SupportContext.Deposit>> choices(@PathVariable String id) {
        return R.data(context.choices(identity.login(), id));
    }

    @Operation(summary = "客户主动关联本人入金订单")
    @ApiOperationSupport(order = 2)
    @PostMapping("/user/sessions/{id}/deposits")
    R<Message> share(@PathVariable String id, @RequestBody Share input) {
        return R.data(context.share(identity.login(), id, input.id(), input.clientId()));
    }

    @Operation(summary = "查看本次咨询的客户资料和关联订单")
    @ApiOperationSupport(order = 3)
    @GetMapping("/desk/sessions/{id}/context")
    R<SupportContext.Profile> profile(@PathVariable String id) {
        return R.data(context.profile(identity.desk(), id));
    }

    @Operation(summary = "查看已分享的订单卡片")
    @ApiOperationSupport(order = 4)
    @GetMapping("/{scope:user|desk}/sessions/{id}/deposits/{seq}")
    R<SupportContext.Deposit> card(
            @PathVariable String scope, @PathVariable String id, @PathVariable long seq) {
        Actor actor = scope.equals("desk") ? identity.desk() : identity.login();
        return R.data(context.card(actor, id, seq));
    }

    @ExceptionHandler(Problem.class)
    ResponseEntity<R<Void>> error(Problem e) {
        return ResponseEntity.status(e.code).body(R.fail(e.code, e.getMessage()));
    }
}
