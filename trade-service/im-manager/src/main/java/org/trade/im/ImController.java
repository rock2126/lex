package org.trade.im;

import static org.trade.im.ImTypes.*;

import com.github.xiaoymin.knife4j.annotations.ApiOperationSupport;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import jakarta.servlet.http.HttpServletRequest;

import org.springblade.core.tool.api.R;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.http.ResponseEntity;
import org.springframework.retry.support.RetryTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@Tag(name = "在线客服")
@RestController
public class ImController {
    record Open(String language, VisitorIdentity.Hints device) {}

    record Send(String clientId, String body, String language) {}

    record Cursor(long seq) {}

    record Change(String action, int version, String target, String team) {}

    record Accept(String code, String language) {}

    record Flag(boolean blocked) {}

    private final ConversationService service;
    private final ImIdentity identity;
    private final VisitorIdentity visitors;
    private final KnowledgeService knowledge;
    private final SupportService support;
    private final RoutingService routing;
    private final RetryTemplate sendRetry =
            RetryTemplate.builder()
                    .maxAttempts(3)
                    .uniformRandomBackoff(10, 50)
                    .retryOn(PessimisticLockingFailureException.class)
                    .build();

    ImController(
            ConversationService service,
            ImIdentity identity,
            KnowledgeService knowledge,
            SupportService support,
            RoutingService routing,
            VisitorIdentity visitors) {
        this.visitors = visitors;
        this.routing = routing;
        this.support = support;
        this.service = service;
        this.identity = identity;
        this.knowledge = knowledge;
    }

    private Actor actor(String scope, HttpServletRequest req) {
        return switch (scope) {
            case "guest" -> identity.guest(req.getHeader("X-Im-Guest"));
            case "desk" -> identity.desk();
            case "user" -> identity.login();
            default -> throw new Problem(404, "NOT_FOUND");
        };
    }

    @ExceptionHandler(Problem.class)
    public ResponseEntity<R<Void>> problem(Problem e) {
        return ResponseEntity.status(e.code).body(R.fail(e.code, e.getMessage()));
    }

    @ExceptionHandler(org.springframework.dao.DataAccessException.class)
    public ResponseEntity<R<Void>> storageFailure(
            org.springframework.dao.DataAccessException failure) {
        boolean transientFailure =
                failure instanceof org.springframework.dao.TransientDataAccessException
                        || failure
                                instanceof
                                org.springframework.dao.DataAccessResourceFailureException;
        int code = transientFailure ? 503 : 500;
        org.slf4j.LoggerFactory.getLogger(ImController.class)
                .error("IM storage operation failed ({})", failure.getClass().getSimpleName());
        return ResponseEntity.status(code)
                .body(R.fail(code, transientFailure ? "TEMPORARILY_UNAVAILABLE" : "STORAGE_ERROR"));
    }

    @PostMapping("/guest/token")
    public R<String> token(HttpServletRequest req) {
        return R.data(identity.issue(req));
    }

    @PostMapping("/{scope:guest|user}/sessions")
    public R<Session> open(
            @PathVariable String scope, @RequestBody Open body, HttpServletRequest req) {
        Actor owner = actor(scope, req);
        Session session =
                owner.guest()
                        ? service.openGuest(req.getHeader("X-Im-Guest"), body.language())
                        : service.open(owner, body.language());
        String agentName =
                owner.id().startsWith("a:")
                        ? org.springblade.core.secure.utils.AuthUtil.getUser().getUserName()
                        : "";
        visitors.recordVisit(session, owner, body.device(), req, agentName);
        return R.data(session);
    }

    @GetMapping("/{scope:guest|user}/sessions")
    public R<List<HistoryItem>> sessions(
            @PathVariable String scope,
            @RequestParam(defaultValue = "0") long before,
            @RequestParam(required = false) String cursor,
            HttpServletRequest req) {
        return R.data(service.list(actor(scope, req), before, cursor));
    }

    @GetMapping("/{scope:guest|user|desk}/sessions/{id}")
    public R<ThreadView> thread(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestParam(defaultValue = "0") long after,
            HttpServletRequest req) {
        Actor caller = actor(scope, req);
        return R.data(
                caller.staff()
                        ? service.thread(caller, id, after)
                        : service.participantThread(caller, id, after));
    }

    @PostMapping("/{scope:guest|user|desk}/sessions/{id}/messages")
    public R<Message> send(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestBody Send body,
            HttpServletRequest req) {
        // The proxy starts a new transaction per attempt. The same client ID is used throughout.
        return R.data(
                sendRetry.execute(
                        attempt ->
                                service.send(
                                        actor(scope, req),
                                        id,
                                        body.clientId(),
                                        body.body(),
                                        null,
                                        body.language())));
    }

    @PostMapping(
            value = "/{scope:guest|user|desk}/sessions/{id}/attachments",
            consumes = "multipart/form-data")
    public R<Message> upload(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestParam String clientId,
            @RequestParam(defaultValue = "") String body,
            @RequestParam(required = false) String language,
            @RequestParam org.springframework.web.multipart.MultipartFile file,
            HttpServletRequest req)
            throws java.io.IOException {
        Actor who = actor(scope, req);
        ImUpload upload = ImUpload.from(file);
        return R.data(
                sendRetry.execute(
                        attempt -> service.send(who, id, clientId, body, upload, language)));
    }

    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    public ResponseEntity<R<Void>> tooLarge() {
        return ResponseEntity.status(413).body(R.fail(413, "FILE_TOO_LARGE"));
    }

    @GetMapping("/{scope:guest|user|desk}/sessions/{id}/attachments/{seq}")
    public ResponseEntity<byte[]> download(
            @PathVariable String scope,
            @PathVariable String id,
            @PathVariable long seq,
            HttpServletRequest req) {
        var file = service.download(actor(scope, req), id, seq);
        return ResponseEntity.ok()
                .cacheControl(org.springframework.http.CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "default-src 'none'; sandbox")
                .header(
                        "Content-Disposition",
                        org.springframework.http.ContentDisposition.attachment()
                                .filename(file.filename(), java.nio.charset.StandardCharsets.UTF_8)
                                .build()
                                .toString())
                .contentType(org.springframework.http.MediaType.parseMediaType(file.mediaType()))
                .body(file.data());
    }

    @PutMapping("/{scope:guest|user|desk}/sessions/{id}/read")
    public R<Boolean> read(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestBody Cursor body,
            HttpServletRequest req) {
        service.read(actor(scope, req), id, body.seq());
        return R.data(true);
    }

    @PostMapping("/{scope:guest|user|desk}/sessions/{id}/actions")
    public R<Session> action(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestBody Change body,
            HttpServletRequest req) {
        return R.data(
                service.action(
                        actor(scope, req),
                        id,
                        text(body.action(), 16),
                        body.version(),
                        body.target(),
                        body.team()));
    }

    @GetMapping("/desk/sessions")
    public R<List<Session>> desk(
            @RequestParam(defaultValue = "waiting") String tab,
            @RequestParam(defaultValue = "0") long before,
            @RequestParam(required = false) String cursor) {
        return R.data(service.desk(identity.desk(), tab, before, cursor));
    }

    @GetMapping("/desk/sessions/{id}/transfer-targets")
    public R<List<TransferTarget>> transferTargets(
            @PathVariable String id, @RequestParam(defaultValue = "") String keyword) {
        return R.data(service.transferTargets(identity.desk(), id, keyword));
    }

    @GetMapping("/desk/me")
    public R<Map<String, Object>> me() {
        Actor actor = identity.desk();
        service.heartbeat(actor);
        return R.data(
                Map.of(
                        "id",
                        actor.id(),
                        "name",
                        identity.name(actor),
                        "supervisor",
                        actor.supervisor(),
                        "status",
                        routing.status(actor)));
    }

    record BrandSetting(String brand, boolean enabled) {}

    record AgentGrant(String brand, String userId, boolean grant) {}

    @GetMapping("/desk/brand")
    public R<Boolean> brand(@RequestParam String brand) {
        Actor staff = identity.desk();
        require(staff.supervisor(), 403, "SUPERVISOR_REQUIRED");
        return R.data(service.aiEnabled(staff.tenant(), brand));
    }

    @PostMapping("/desk/brand")
    public R<Boolean> brand(@RequestBody BrandSetting args) {
        service.configure(identity.desk(), args.brand(), args.enabled());
        return R.data(true);
    }

    @PostMapping("/desk/queue")
    public R<Boolean> queue(@RequestBody AgentGrant args) {
        service.grantQueue(identity.desk(), args.brand(), args.userId(), args.grant());
        return R.data(true);
    }

    @GetMapping("/desk/faq")
    public R<List<Faq>> faqs() {
        return R.data(knowledge.list(identity.desk()));
    }

    @PostMapping("/desk/faq")
    public R<Boolean> saveFaq(@RequestBody Faq faq) {
        knowledge.save(identity.desk(), faq);
        return R.data(true);
    }

    @GetMapping("/{scope:guest|user}/questions")
    public R<List<String>> questions(
            @PathVariable String scope, @RequestParam String language, HttpServletRequest req) {
        Actor owner = actor(scope, req);
        return R.data(knowledge.questions(owner.tenant(), owner.brand(), language(language)));
    }

    @GetMapping("/{scope:guest|user}/me")
    @ApiOperationSupport(order = 1)
    @Operation(summary = "查看当前会话身份")
    public R<Participant> participant(@PathVariable String scope, HttpServletRequest req) {
        return R.data(support.participant(actor(scope, req)));
    }

    @GetMapping("/{scope:guest|user}/articles")
    @ApiOperationSupport(order = 2)
    @Operation(summary = "查看已发布帮助文章")
    public R<List<Article>> articles(
            @PathVariable String scope, @RequestParam String language, HttpServletRequest req) {
        return R.data(knowledge.articles(actor(scope, req), language));
    }

    @GetMapping("/{scope:guest|user}/sessions/{id}/rating")
    @ApiOperationSupport(order = 3)
    @Operation(summary = "查看客服评价")
    public R<Rating> rating(
            @PathVariable String scope, @PathVariable String id, HttpServletRequest req) {
        return R.data(support.rating(actor(scope, req), id));
    }

    record SubmitRating(
            java.math.BigDecimal score, String solved, String comment, Integer version) {}

    @PostMapping("/{scope:guest|user}/sessions/{id}/rating")
    @ApiOperationSupport(order = 4)
    @Operation(summary = "评价已结束的客服会话")
    public R<Boolean> rate(
            @PathVariable String scope,
            @PathVariable String id,
            @RequestBody SubmitRating body,
            HttpServletRequest req) {
        Actor owner = actor(scope, req);
        require(
                body.score() != null
                        && body.score().compareTo(java.math.BigDecimal.ONE) >= 0
                        && body.score().compareTo(java.math.BigDecimal.valueOf(5)) <= 0
                        && body.score().stripTrailingZeros().scale() <= 0,
                400,
                "INVALID_RATING");
        support.rate(
                owner,
                id,
                new Rating(body.score().intValueExact(), body.solved(), body.comment()),
                body.version());
        return R.data(true);
    }

    @PostMapping("/desk/sessions/{id}/assist")
    @Operation(summary = "生成仅供坐席审阅的会话摘要和回复草稿")
    @ApiOperationSupport(order = 40)
    public R<Assistance> assist(@PathVariable String id) {
        Actor actor = identity.desk();
        Session s = support.assistSession(actor, id);
        Assistance draft = knowledge.assist(actor.tenant(), s);
        Session current = support.assistSession(identity.desk(), id);
        require(s.version() == current.version() && s.seq() == current.seq(), 409, "STATE_CHANGED");
        return R.data(draft);
    }

    @GetMapping("/desk/inbox")
    @ApiOperationSupport(order = 5)
    @Operation(summary = "查询客服收件箱")
    public R<List<InboxItem>> inbox(
            @RequestParam(defaultValue = "all") String tab,
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "") String priority,
            @RequestParam(defaultValue = "0") long before,
            @RequestParam(required = false) String cursor,
            @RequestParam(defaultValue = "") String team) {
        return R.data(support.inbox(identity.desk(), tab, keyword, priority, before, cursor, team));
    }

    @GetMapping("/desk/overview")
    @ApiOperationSupport(order = 6)
    @Operation(summary = "查看客服概览")
    public R<Overview> overview() {
        return R.data(support.overview(identity.desk()));
    }

    @GetMapping("/desk/sessions/{id}/detail")
    @ApiOperationSupport(order = 7)
    @Operation(summary = "查看客服会话详情")
    public R<Detail> detail(@PathVariable String id) {
        return R.data(support.detail(identity.desk(), id));
    }

    @PostMapping("/desk/sessions/{id}/notes")
    @ApiOperationSupport(order = 8)
    @Operation(summary = "添加内部备注")
    public R<Boolean> note(@PathVariable String id, @RequestBody Send body) {
        support.note(identity.desk(), id, body.clientId(), body.body());
        return R.data(true);
    }

    @PostMapping("/desk/sessions/{id}/metadata")
    @ApiOperationSupport(order = 9)
    @Operation(summary = "更新会话优先级、标签或稍后提醒")
    public R<Boolean> metadata(@PathVariable String id, @RequestBody Metadata body) {
        support.metadata(identity.desk(), id, body);
        return R.data(true);
    }

    @GetMapping("/{scope:guest|user}/policy")
    @ApiOperationSupport(order = 10)
    @Operation(summary = "获取当前品牌客服配置")
    public R<Policy> policy(@PathVariable String scope, HttpServletRequest req) {
        Actor actor = actor(scope, req);
        return R.data(routing.policy(actor.tenant(), actor.brand()));
    }

    @GetMapping("/desk/policy")
    @ApiOperationSupport(order = 11)
    @Operation(summary = "查看品牌客服配置")
    public R<Policy> settings(@RequestParam String brand) {
        return R.data(routing.settings(identity.desk(), brand));
    }

    @PostMapping("/desk/policy")
    @ApiOperationSupport(order = 12)
    @Operation(summary = "更新品牌客服配置")
    public R<Boolean> settings(@RequestBody Policy policy) {
        routing.save(identity.desk(), policy);
        return R.data(true);
    }

    @GetMapping("/desk/staff")
    @ApiOperationSupport(order = 13)
    @Operation(summary = "查询品牌坐席负载及状态")
    public R<List<Staff>> staff(@RequestParam String brand) {
        return R.data(routing.staff(identity.desk(), brand));
    }

    @PostMapping("/desk/staff")
    @ApiOperationSupport(order = 14)
    @Operation(summary = "设置品牌坐席容量及团队")
    public R<Boolean> assign(@RequestBody Assignment assignment) {
        routing.assign(identity.desk(), assignment);
        return R.data(true);
    }

    record Presence(String status) {}

    @PostMapping("/desk/presence")
    @ApiOperationSupport(order = 15)
    @Operation(summary = "更新本人接待状态")
    public R<Boolean> presence(@RequestBody Presence body) {
        routing.presence(identity.desk(), body.status());
        return R.data(true);
    }

    @GetMapping("/desk/mentions")
    @ApiOperationSupport(order = 16)
    @Operation(summary = "查询可在备注中提及的坐席")
    public R<List<Mention>> mentions(
            @RequestParam String brand, @RequestParam(required = false) String sessionId) {
        Actor staff = identity.desk();
        return R.data(
                sessionId == null
                        ? routing.mentions(staff, brand)
                        : support.mentions(staff, brand, sessionId));
    }

    @GetMapping("/desk/audit")
    @ApiOperationSupport(order = 17)
    @Operation(summary = "查看客服操作记录")
    public R<List<Audit>> audit() {
        return R.data(routing.audit(identity.desk()));
    }

    @GetMapping("/desk/contacts")
    @ApiOperationSupport(order = 18)
    @Operation(summary = "查询客服联系人")
    public R<List<Contact>> contacts(
            @RequestParam(defaultValue = "") String keyword,
            @RequestParam(defaultValue = "0") long before,
            @RequestParam(required = false) String cursor) {
        return R.data(support.contacts(identity.desk(), keyword, before, cursor));
    }

    @GetMapping("/desk/monitor")
    @ApiOperationSupport(order = 19)
    @Operation(summary = "查询近期评价及超时会话")
    public R<Monitor> monitor() {
        return R.data(support.monitor(identity.desk()));
    }

    @PostMapping("/user/invites")
    public R<String> invite() {
        return R.data(service.invite(identity.login()));
    }

    @PostMapping("/user/contacts")
    public R<Session> accept(@RequestBody Accept body) {
        return R.data(service.accept(identity.login(), body.code(), body.language()));
    }

    @PostMapping("/user/sessions/{id}/block")
    public R<Boolean> block(@PathVariable String id, @RequestBody Flag body) {
        service.block(identity.login(), id, body.blocked());
        return R.data(true);
    }

    @PostMapping("/user/claim-guest")
    public R<Boolean> claimGuest(@RequestHeader("X-Im-Guest") String token) {
        service.claimGuest(identity.login(), token);
        return R.data(true);
    }
}
