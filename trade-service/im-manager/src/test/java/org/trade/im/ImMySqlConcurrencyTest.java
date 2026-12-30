package org.trade.im;

import static org.junit.jupiter.api.Assertions.*;
import static org.trade.im.ImTypes.*;

import com.fasterxml.jackson.databind.ObjectMapper;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springblade.core.plugin.mqtt.service.IMqttProducerService;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;
import java.util.concurrent.*;
import java.util.function.Supplier;

import javax.sql.DataSource;

/**
 * Run with tests/with-test-services.sh, which provisions disposable MySQL 8 and the Blade schema.
 */
@EnabledIfEnvironmentVariable(named = "LEX_SQL_TEST_URL", matches = ".+")
class ImMySqlConcurrencyTest {
    private final String tenant = "im" + id().substring(0, 8);
    private final Actor customer = new Actor(tenant, "u:71", false, false);
    private JdbcTemplate db;
    private TransactionTemplate tx;
    private ImIdentity identity;
    private ConversationService sessions;
    private KnowledgeService knowledge;
    private ImWorker nodeA, nodeB;

    @BeforeEach
    void setUp() {
        DataSource source =
                new DriverManagerDataSource(
                        System.getenv("LEX_SQL_TEST_URL"),
                        "root",
                        System.getenv("LEX_SQL_TEST_PASSWORD"));
        new ResourceDatabasePopulator(new ClassPathResource("db/im-schema.sql")).execute(source);
        db = new JdbcTemplate(source);
        tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        identity = new ImIdentity(db, new ImSites(new ObjectMapper(), "", tenant));
        knowledge = new KnowledgeService(db, new ObjectMapper(), "", "");
        sessions = new ConversationService(db, identity, knowledge, true, new RoutingService(db));
        nodeA = node(knowledge);
        nodeB = node(knowledge);
    }

    private ImWorker node(KnowledgeService service) {
        return new ImWorker(
                db,
                tx,
                sessions,
                service,
                new DefaultListableBeanFactory().getBeanProvider(IMqttProducerService.class),
                new SimpleMeterRegistry(),
                2,
                java.time.Duration.ofSeconds(60));
    }

    private <T> T commit(Supplier<T> task) {
        return tx.execute(status -> task.get());
    }

    @Test
    void revokedQueueMembershipCannotBeUsedWhileRemovalIsCommitting() throws Exception {
        var seat = new Actor(tenant, "u:93", true, false);
        var owner = new Actor(tenant, "u:73", false, false, "north");
        var routing = new RoutingService(db);
        var queued =
                commit(
                        () -> {
                            db.update(
                                    "INSERT INTO im_queue_agent(tenant,brand,actor) VALUES(?,?,?)",
                                    tenant,
                                    owner.brand(),
                                    seat.id());
                            routing.presence(seat, "offline");
                            String id = sessions.open(owner, "zh-CN").id();
                            return sessions.action(owner, id, "handoff", 0, null);
                        });
        tx.setIsolationLevel(
                org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        var pool = Executors.newSingleThreadExecutor();
        try {
            Future<String> request =
                    commit(
                            () -> {
                                sessions.grantQueue(
                                        new Actor(tenant, "u:96", true, true),
                                        owner.brand(),
                                        "93",
                                        false);
                                var pending =
                                        pool.submit(
                                                () -> {
                                                    try {
                                                        return commit(
                                                                        () ->
                                                                                sessions.action(
                                                                                        seat,
                                                                                        queued.id(),
                                                                                        "claimOnline",
                                                                                        queued
                                                                                                .version(),
                                                                                        null))
                                                                .state();
                                                    } catch (Problem e) {
                                                        return e.getMessage();
                                                    }
                                                });
                                assertThrows(
                                        TimeoutException.class,
                                        () -> pending.get(400, TimeUnit.MILLISECONDS));
                                return pending;
                            });
            assertEquals("SESSION_FORBIDDEN", request.get(10, TimeUnit.SECONDS));
            assertEquals("WAITING", sessions.load(tenant, queued.id(), false).state());
            assertEquals("offline", routing.status(seat));
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void twoOfflineSeatsClaimingTogetherOnlyBringTheWinnerOnline() throws Exception {
        var first = new Actor(tenant, "u:91", true, false);
        var second = new Actor(tenant, "u:92", true, false);
        var routing = new RoutingService(db);
        var queued =
                commit(
                        () -> {
                            routing.presence(first, "offline");
                            routing.presence(second, "offline");
                            String id = sessions.open(customer, "zh-CN").id();
                            return sessions.action(customer, id, "handoff", 0, null);
                        });
        tx.setIsolationLevel(
                org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        var pool = Executors.newFixedThreadPool(2);
        var gate = new CyclicBarrier(2);
        try {
            List<Future<String>> claims = new ArrayList<>();
            for (Actor seat : List.of(first, second)) {
                claims.add(
                        pool.submit(
                                () -> {
                                    gate.await(10, TimeUnit.SECONDS);
                                    try {
                                        return commit(
                                                        () ->
                                                                sessions.action(
                                                                        seat,
                                                                        queued.id(),
                                                                        "claimOnline",
                                                                        queued.version(),
                                                                        null))
                                                .agent();
                                    } catch (Problem e) {
                                        assertEquals("STATE_CHANGED", e.getMessage());
                                        return "conflict";
                                    }
                                }));
            }
            String one = claims.get(0).get(15, TimeUnit.SECONDS);
            String two = claims.get(1).get(15, TimeUnit.SECONDS);
            var assigned = sessions.load(tenant, queued.id(), false);
            assertEquals(Set.of(assigned.agent(), "conflict"), Set.of(one, two));
            assertEquals(queued.version() + 1, assigned.version());
            for (Actor seat : List.of(first, second)) {
                assertEquals(
                        seat.id().equals(assigned.agent()) ? "online" : "offline",
                        routing.status(seat));
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentRetriesProduceOneContiguousTranscript() throws Exception {
        var pool = Executors.newFixedThreadPool(12);
        try {
            List<Callable<String>> opens = new ArrayList<>();
            for (int i = 0; i < 24; i++)
                opens.add(() -> commit(() -> sessions.open(customer, "en-US")).id());
            Set<String> ids = new HashSet<>();
            for (var result : pool.invokeAll(opens)) ids.add(result.get());
            assertEquals(1, ids.size());
            String session = ids.iterator().next();
            commit(() -> sessions.action(customer, session, "handoff", 0, null));
            List<Callable<Message>> sends = new ArrayList<>();
            for (int i = 0; i < 40; i++) {
                String key = "message-" + i;
                for (int attempt = 0; attempt < 3; attempt++)
                    sends.add(() -> commit(() -> sessions.send(customer, session, key, key)));
            }
            Collections.shuffle(sends, new Random(31));
            Map<String, Long> seen = new HashMap<>();
            for (var result : pool.invokeAll(sends)) {
                Message m = result.get();
                Long prior = seen.putIfAbsent(m.body(), m.seq());
                if (prior != null) assertEquals(prior.longValue(), m.seq());
            }
            var messages = sessions.thread(customer, session, 0).messages();
            assertEquals(40, seen.size());
            assertEquals(41, messages.size());
            for (int i = 0; i < messages.size(); i++) assertEquals(i + 1, messages.get(i).seq());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void expiredLeaseRejectsOriginalWorkerEvenIfModelFinishesLater() throws Exception {
        CountDownLatch started = new CountDownLatch(1), release = new CountDownLatch(1);
        var pool = Executors.newSingleThreadExecutor();
        try {
            Faq answer = new Faq(null, "en-US", "Where is help?", "From support", 0, true);
            knowledge.save(new Actor(tenant, "u:9", true, true), answer);
            KnowledgeService slow =
                    new KnowledgeService(db, new ObjectMapper(), "", "") {
                        @Override
                        Reply answer(String t, Session session, long seq, String input)
                                throws Exception {
                            started.countDown();
                            if (!release.await(15, TimeUnit.SECONDS)) throw new TimeoutException();
                            return super.answer(t, session, seq, input);
                        }
                    };
            nodeA = node(slow);
            String sid = commit(() -> sessions.open(customer, "en-US")).id();
            commit(() -> sessions.send(customer, sid, "question", "Where is help"));
            var old = pool.submit(nodeA::answer);
            assertTrue(started.await(10, TimeUnit.SECONDS));
            nodeB.answer();
            assertEquals(1, sessions.thread(customer, sid, 0).messages().size());
            db.update("UPDATE im_work SET available_at=0 WHERE session_id=? AND kind='AI'", sid);
            nodeB.answer();
            release.countDown();
            old.get(10, TimeUnit.SECONDS);
            var messages = sessions.thread(customer, sid, 0).messages();
            assertEquals(2, messages.size());
            assertEquals("AI", messages.get(1).kind());
            assertEquals(
                    0,
                    db.queryForObject(
                            "SELECT COUNT(*) FROM im_work WHERE session_id=? AND kind='AI'",
                            Integer.class,
                            sid));
        } finally {
            release.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentOpenRespectsDisabledBrandAndDeduplicatesCustomer() throws Exception {
        Actor admin = new Actor(tenant, "u:9", true, true);
        commit(
                () -> {
                    sessions.configure(admin, "north", true);
                    return true;
                });
        var pool = Executors.newFixedThreadPool(10);
        try {
            List<Callable<Void>> tasks = new ArrayList<>();
            for (int i = 0; i < 40; i++) {
                Actor participant = new Actor(tenant, "u:" + i, false, false, "north");
                tasks.add(
                        () -> {
                            commit(() -> sessions.open(participant, "en-US"));
                            return null;
                        });
            }
            tasks.add(
                    8,
                    () -> {
                        commit(
                                () -> {
                                    sessions.configure(admin, "north", false);
                                    return true;
                                });
                        return null;
                    });
            for (var result : pool.invokeAll(tasks)) result.get();
            assertEquals(
                    40,
                    db.queryForObject(
                            "SELECT COUNT(*) FROM im_session WHERE tenant=? AND brand='north'",
                            Integer.class,
                            tenant));
            var owner = new Actor(tenant, "u:50", false, false, "north");
            Set<String> active = new HashSet<>();
            for (var result :
                    pool.invokeAll(
                            Collections.nCopies(
                                    8,
                                    (Callable<Session>)
                                            () -> commit(() -> sessions.open(owner, "zh-CN"))))) {
                Session s = result.get();
                assertEquals("WAITING", s.state());
                assertEquals(1, s.seq());
                active.add(s.id());
            }
            assertEquals(1, active.size());
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void transferFiltersEligibleAgentsAndPreservesTheConversation() {
        tx.executeWithoutResult(
                status -> {
                    status.setRollbackOnly();
                    long base = ThreadLocalRandom.current().nextLong(1L << 60, 1L << 61);
                    String next = Long.toString(base + 1);
                    Actor sender = new Actor(tenant, "u:" + base, true, false);
                    Actor recipient = new Actor(tenant, "u:" + next, true, false);
                    Actor admin = new Actor(tenant, "u:9", true, true);
                    db.update(
                            "INSERT INTO blade_role(id,tenant_id,role_alias,is_deleted)"
                                    + " VALUES(?,?,'support',0),(?,?,'administrator',0)",
                            base,
                            tenant,
                            base + 1,
                            tenant);
                    db.update(
                            "INSERT INTO blade_menu(id,code,is_deleted) VALUES(?,'msg:im-desk',0)",
                            base);
                    db.update(
                            "INSERT INTO blade_role_menu(id,role_id,menu_id) VALUES(?,?,?)",
                            base,
                            base,
                            base);
                    db.update(
                            """
INSERT INTO blade_user(id,tenant_id,role_id,name,status,is_deleted) VALUES
(?,?,?,'Sender',1,0),(?,?,?,'Robin',1,0),(?,?,?,'Supervisor',1,0),
(?,?,?,'Inactive',0,0),(?,?,?,'Deleted',1,1),(?,?,NULL,'No role',1,0),
(?,?,?,'Other tenant',1,0)
""",
                            base,
                            tenant,
                            base,
                            base + 1,
                            tenant,
                            base,
                            base + 2,
                            tenant,
                            base + 1,
                            base + 3,
                            tenant,
                            base,
                            base + 4,
                            tenant,
                            base,
                            base + 5,
                            tenant,
                            base + 6,
                            "other",
                            base);
                    var mixedCaseBrand =
                            new Session(
                                    id(),
                                    "Default",
                                    "SUPPORT",
                                    customer.id(),
                                    null,
                                    "HUMAN",
                                    sender.id(),
                                    "en-US",
                                    2,
                                    0,
                                    null,
                                    now());
                    assertTrue(
                            identity.transferTargets(tenant, mixedCaseBrand, "", null).isEmpty());
                    assertTrue(
                            identity.transferTargets(tenant, mixedCaseBrand, "", next).isEmpty());

                    String id = sessions.open(customer, "en-US").id();
                    sessions.action(customer, id, "handoff", 0, null);
                    sessions.action(sender, id, "claim", 1, null);
                    var original = sessions.send(sender, id, "msg", "I will transfer you");
                    var robin =
                            new TransferTarget(next, "Robin", "general", "offline", 5, 0, false);
                    assertEquals(
                            List.of(
                                    robin,
                                    new TransferTarget(
                                            Long.toString(base + 2),
                                            "Supervisor",
                                            "general",
                                            "offline",
                                            5,
                                            0,
                                            false)),
                            sessions.transferTargets(sender, id, ""));
                    assertEquals(List.of(robin), sessions.transferTargets(admin, id, " Rob "));
                    assertEquals(List.of(robin), sessions.transferTargets(sender, id, next));
                    assertTrue(sessions.transferTargets(sender, id, "%").isEmpty());
                    assertEquals(
                            409,
                            assertThrows(
                                            Problem.class,
                                            () -> sessions.action(sender, id, "transfer", 2, next))
                                    .code);
                    for (String target :
                            List.of(Long.toString(base), "0" + next, Long.toString(base + 3))) {
                        assertEquals(
                                400,
                                assertThrows(
                                                Problem.class,
                                                () ->
                                                        sessions.action(
                                                                sender, id, "transfer", 2, target))
                                        .code);
                    }
                    var routing = new RoutingService(db);
                    var support = new SupportService(db, sessions, routing);
                    routing.assign(
                            admin,
                            new Assignment("default", recipient.id(), 1, "deposit", "Charlie"));
                    assertEquals(
                            List.of("deposit", "trading", "general", "review"),
                            support.detail(sender, id).teams());
                    routing.presence(recipient, "busy");
                    assertFalse(sessions.transferTargets(sender, id, next).get(0).available());
                    assertEquals(
                            409,
                            assertThrows(
                                            Problem.class,
                                            () -> sessions.action(sender, id, "transfer", 2, next))
                                    .code);
                    routing.presence(recipient, "online");
                    assertEquals(
                            400,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            sender,
                                                            id,
                                                            "transfer",
                                                            2,
                                                            next,
                                                            "unknown"))
                                    .code);
                    Session moved = sessions.action(sender, id, "transfer", 2, next, "trading");
                    assertEquals("trading", support.detail(recipient, id).item().team());
                    assertEquals(1, support.inbox(admin, "all", "", "", 0, null, "trading").size());
                    assertEquals("", sessions.participantThread(customer, id, 0).team());
                    assertEquals(
                            "Charlie", sessions.participantThread(customer, id, 0).agentName());
                    assertEquals(recipient.id(), moved.agent());
                    assertEquals(3, moved.version());
                    assertEquals("TRANSFERRED", moved.reason());
                    assertEquals(
                            409,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            admin,
                                                            id,
                                                            "transfer",
                                                            2,
                                                            Long.toString(base)))
                                    .code);
                    assertTrue(sessions.desk(sender, "mine", 0, null).isEmpty());
                    assertEquals(List.of(moved), sessions.desk(recipient, "mine", 0, null));
                    assertEquals(
                            403,
                            assertThrows(
                                            Problem.class,
                                            () -> sessions.send(sender, id, "late", "Late reply"))
                                    .code);
                    var history = sessions.thread(recipient, id, 0).messages();
                    var originalMessage =
                            history.stream()
                                    .filter(m -> m.seq() == original.seq())
                                    .findFirst()
                                    .orElseThrow();
                    assertEquals(original.body(), originalMessage.body());
                    assertEquals("Sender", originalMessage.authorName());
                    assertEquals("TRANSFERRED", history.get(history.size() - 1).body());
                    var reply = sessions.send(recipient, id, "reply", "I can help");
                    var delivered = sessions.thread(customer, id, moved.seq()).messages();
                    assertEquals(
                            List.of(
                                    new Message(
                                            reply.seq(),
                                            reply.author(),
                                            reply.kind(),
                                            reply.body(),
                                            reply.createdAt(),
                                            reply.attachment(),
                                            "Charlie")),
                            delivered);
                    var viewer = sessions.thread(customer, id, 0).messages();
                    assertEquals(
                            "",
                            viewer.stream()
                                    .filter(m -> m.seq() == original.seq())
                                    .findFirst()
                                    .orElseThrow()
                                    .authorName());

                    var otherCustomer = new Actor(tenant, "u:82", false, false);
                    Session waiting = sessions.open(otherCustomer, "en-US");
                    sessions.action(otherCustomer, waiting.id(), "handoff", 0, null);
                    assertEquals(
                            409,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            recipient,
                                                            waiting.id(),
                                                            "claim",
                                                            1,
                                                            null))
                                    .code);
                    assertEquals(
                            409,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            admin,
                                                            waiting.id(),
                                                            "transfer",
                                                            1,
                                                            next))
                                    .code);
                    assertEquals(
                            403,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            sender,
                                                            waiting.id(),
                                                            "transfer",
                                                            1,
                                                            next))
                                    .code);
                    var queue = sessions.action(recipient, id, "queue", moved.version(), "deposit");
                    assertEquals("WAITING", queue.state());
                    assertEquals("deposit", support.detail(sender, id).item().team());
                    assertEquals(
                            recipient.id(),
                            sessions.action(admin, waiting.id(), "transfer", 1, next).agent());
                    assertEquals(1, support.overview(admin).agents().get(0).active());
                    assertTrue(
                            support.mentions(admin, "default", waiting.id()).stream()
                                    .noneMatch(m -> m.id().equals(sender.id())));
                    Actor north = new Actor(tenant, "u:81", false, false, "north");
                    String other = sessions.open(north, "en-US").id();
                    sessions.action(north, other, "handoff", 0, null);
                    sessions.action(admin, other, "claim", 1, null);
                    assertTrue(sessions.transferTargets(admin, other, "").isEmpty());
                    sessions.grantQueue(admin, "north", next, true);
                    assertEquals(
                            List.of(
                                    new TransferTarget(
                                            next, "Robin", "general", "online", 5, 0, true)),
                            sessions.transferTargets(admin, other, ""));
                    sessions.grantQueue(admin, "north", next, false);
                    assertEquals(
                            400,
                            assertThrows(
                                            Problem.class,
                                            () ->
                                                    sessions.action(
                                                            admin, other, "transfer", 2, next))
                                    .code);
                });
    }

    @Test
    void roleRevocationAndDeactivationApplyToAnExistingLogin() {
        tx.executeWithoutResult(
                status -> {
                    status.setRollbackOnly();
                    long role = ThreadLocalRandom.current().nextLong(1000000000L, 2000000000L);
                    String selection = Long.toString(role);
                    db.update(
                            "INSERT INTO blade_role(id,tenant_id,role_alias,is_deleted)"
                                    + " VALUES(?,?,?,0)",
                            role,
                            tenant,
                            "administrator");
                    db.update(
                            "INSERT INTO blade_user(id,tenant_id,role_id,status,is_deleted)"
                                    + " VALUES(?,?,?,1,0)",
                            role,
                            tenant,
                            selection);
                    assertEquals(2, identity.deskLevel(tenant, selection, selection));
                    assertEquals(0, identity.deskLevel(tenant, selection, "5"));
                    db.update("UPDATE blade_role SET role_alias='agent' WHERE id=?", role);
                    assertEquals(0, identity.deskLevel(tenant, selection, selection));
                    db.update(
                            "INSERT INTO blade_menu(id,code,is_deleted) VALUES(?,'msg:im-desk',0)",
                            role);
                    db.update(
                            "INSERT INTO blade_role_menu(id,role_id,menu_id) VALUES(?,?,?)",
                            role,
                            role,
                            role);
                    assertEquals(1, identity.deskLevel(tenant, selection, selection));
                    db.update("UPDATE blade_user SET status=0 WHERE id=?", role);
                    assertEquals(0, identity.deskLevel(tenant, selection, selection));
                });
    }

    @Test
    void onlineTeamCapacitySurvivesConcurrentHandoffsAndRevocation() throws Exception {
        var routing = new RoutingService(db);
        var support = new SupportService(db, sessions, routing);
        var admin = new Actor(tenant, "u:100", true, true);
        long role = ThreadLocalRandom.current().nextLong(1L << 60, 1L << 61);
        var staff = new Actor(tenant, "u:" + role, true, true);
        db.update(
                "INSERT INTO blade_role(id,tenant_id,role_alias,is_deleted)"
                        + " VALUES(?,?,'administrator',0)",
                role,
                tenant);
        db.update(
                "INSERT INTO blade_user(id,tenant_id,role_id,status,is_deleted,name)"
                        + " VALUES(?,?,?,1,0,'Morgan')",
                role,
                tenant,
                Long.toString(role));
        routing.assign(admin, new Assignment("default", staff.id(), 1, "deposit"));
        assertFalse(support.participant(customer).online());
        routing.presence(staff, "online");
        assertTrue(support.participant(customer).online());
        assertEquals(
                List.of(new Mention(staff.id(), "Morgan", "deposit")),
                routing.mentions(admin, "default"));
        routing.save(admin, new Policy("default", "Desk", "Welcome", "24/7", true, true, 12));
        var handoff = new TransactionTemplate(tx.getTransactionManager());
        handoff.setIsolationLevel(
                org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        var pool = Executors.newFixedThreadPool(6);
        var start = new CyclicBarrier(6);
        try {
            List<Future<Session>> results = new ArrayList<>();
            for (int i = 0; i < 6; i++) {
                var owner = new Actor(tenant, "u:" + (200 + i), false, false);
                var s = commit(() -> sessions.open(owner, "en-US"));
                results.add(
                        pool.submit(
                                () -> {
                                    start.await(10, TimeUnit.SECONDS);
                                    return handoff.execute(
                                            txn ->
                                                    sessions.action(
                                                            owner, s.id(), "handoff", 0,
                                                            "deposit"));
                                }));
            }
            int assigned = 0;
            for (var future : results) {
                Session s = future.get(15, TimeUnit.SECONDS);
                if (s.state().equals("HUMAN")) {
                    assigned++;
                    assertEquals(staff.id(), s.agent());
                } else assertEquals("WAITING", s.state());
            }
            assertEquals(1, assigned);
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, routing.staff(admin, "default").get(0).active());
        ImIdentity login =
                new ImIdentity(db, new ImSites(new ObjectMapper(), "", tenant)) {
                    @Override
                    Actor desk() {
                        return staff;
                    }
                };
        var controller =
                new ImController(
                        sessions,
                        login,
                        knowledge,
                        support,
                        routing,
                        new VisitorIdentity(db, Optional.empty(), ""));
        long stale = now() - 65000;
        db.update("UPDATE im_presence SET seen_at=? WHERE tenant=?", stale, tenant);
        db.update("UPDATE im_session SET agent_seen_at=? WHERE tenant=?", stale, tenant);
        var me = controller.me().getData();
        assertEquals("online", me.get("status"));
        assertTrue(
                db.queryForObject(
                                "SELECT seen_at FROM im_presence WHERE tenant=?",
                                Long.class,
                                tenant)
                        > stale);
        assertTrue(
                db.queryForObject(
                                "SELECT agent_seen_at FROM im_session WHERE tenant=? AND"
                                        + " state='HUMAN'",
                                Long.class,
                                tenant)
                        > stale);
        assertEquals("Morgan", me.get("name"));
        assertFalse(support.participant(customer).online());
        assertEquals(5, support.overview(staff).waiting());
        assertEquals(6, support.contacts(staff, "", 0, null).size());
        assertEquals(6, support.overview(staff).trend().get(6).received());
        assertEquals(24, support.overview(staff).hourly().size());
        assertEquals(6, support.overview(staff).hourly().stream().mapToLong(Trend::received).sum());
        var item = support.inbox(staff, "mine", "", "", 0, null, "deposit").get(0);
        assertEquals(12, item.slaMinutes());
        assertEquals("Morgan", item.agentName());
        String id = item.session().id();
        commit(
                () -> {
                    support.metadata(staff, id, new Metadata("urgent", List.of("USD"), null, null));
                    return true;
                });
        assertEquals(List.of("USD"), support.detail(staff, id).item().labels());
        commit(() -> sessions.action(staff, id, "close", item.session().version(), "solved"));
        assertEquals(1, support.overview(admin).agents().get(0).solved());
        sessions.configure(admin, "default", false);
        var first = handoff.execute(txn -> sessions.open(customer, "en-US"));
        assertEquals(staff.id(), first.agent());
        assertEquals("HUMAN", first.state());
        assertEquals(
                "WAITING",
                handoff.execute(
                                txn ->
                                        sessions.open(
                                                new Actor(tenant, "u:500", false, false), "en-US"))
                        .state());
        commit(() -> sessions.action(staff, first.id(), "close", first.version(), "done"));
        sessions.configure(admin, "default", true);
        db.update("UPDATE blade_user SET status=0 WHERE id=?", role);
        var s = commit(() -> sessions.open(customer, "en-US"));
        commit(() -> sessions.send(customer, s.id(), "msg1", "agent"));
        assertEquals("WAITING", sessions.thread(customer, s.id(), 0).session().state());
        assertTrue(routing.staff(admin, "default").isEmpty());
    }

    @Test
    void depositSharingRequiresConsentOwnershipAndIndependentOperatorAccess() {
        long uid = ThreadLocalRandom.current().nextLong(1_000_000, 2_000_000_000);
        long order = 9_007_199_254_740_993L + uid;
        db.update(
                "INSERT INTO blade_user(id,tenant_id,name,email,status,is_deleted)"
                        + " VALUES(?,?,?,?,1,0)",
                uid,
                tenant,
                "Demo",
                "test@example.invalid");
        db.update(
                "INSERT INTO crm_client(id,client_group_id,country,is_kyc_auth) VALUES(?,1,'SG',1)",
                uid);
        db.update(
                "INSERT INTO"
                    + " payment_deposit_order(id,order_no,user_id,base_order_amount,base_currency)"
                    + " VALUES(?,?,?,?,?)",
                order,
                "D12345678",
                uid,
                new java.math.BigDecimal("123.00000001"),
                "USD");
        var user = new Actor(tenant, "u:" + uid, false, false);
        long operator = uid + 3000000000L;
        String role = Long.toString(operator);
        var admin = new Actor(tenant, "u:" + operator, true, true, "default", role);
        db.update(
                "INSERT INTO blade_user(id,tenant_id,role_id,status,is_deleted) VALUES(?,?,?,1,0)",
                operator,
                tenant,
                role);
        db.update(
                "INSERT INTO blade_role(id,tenant_id,role_alias,is_deleted)"
                        + " VALUES(?,?,'administrator',0)",
                operator,
                tenant);
        db.update(
                "INSERT INTO blade_menu(id,code,is_deleted)"
                        + " VALUES(?,'customer:list',0),(?,'payment:deposit-order',0)",
                operator,
                operator + 1);
        db.update(
                "INSERT INTO blade_role_menu(id,role_id,menu_id) VALUES(?,?,?),(?,?,?)",
                operator,
                operator,
                operator,
                operator + 1,
                operator,
                operator + 1);
        var context = new SupportContext(db, sessions, identity);
        var s = commit(() -> sessions.open(user, "zh-CN"));
        var desk = new SupportService(db, sessions, new RoutingService(db));
        String oid = Long.toString(order);
        assertTrue(desk.inbox(admin, "all", "D12345678", "", 0, null, "").isEmpty());
        assertTrue(context.profile(admin, s.id()).orders().isEmpty());
        assertEquals("", context.profile(admin, s.id()).email());
        db.update(
                "INSERT INTO blade_scope_api(id,resource_code,is_deleted)"
                        + " VALUES(?,'crm:client:detail',0)",
                operator);
        db.update(
                "INSERT INTO blade_role_scope(id,scope_category,scope_id,role_id) VALUES(?,2,?,?)",
                operator,
                operator,
                operator);
        db.update("UPDATE blade_user SET phone='12345678910' WHERE id=?", uid);
        assertEquals("t**t@example.invalid", context.profile(admin, s.id()).email());
        assertEquals("123****8910", context.profile(admin, s.id()).phone());
        db.update(
                "INSERT INTO trade_account(id,client_id,account_group_id,name,currency_unit,status)"
                        + " VALUES(?,?,1,'Test','USD','1')",
                order,
                uid);
        assertTrue(context.profile(admin, s.id()).accounts().isEmpty());
        db.update(
                "INSERT INTO blade_menu(id,code,is_deleted) VALUES(?,'customer:account',0)",
                operator + 2);
        db.update(
                "INSERT INTO blade_role_menu(id,role_id,menu_id) VALUES(?,?,?)",
                operator + 2,
                operator,
                operator + 2);
        assertTrue(context.profile(admin, s.id()).accounts().isEmpty());
        db.update(
                "INSERT INTO blade_scope_api(id,resource_code,is_deleted)"
                        + " VALUES(?,'core:account:list',0)",
                operator + 2);
        db.update(
                "INSERT INTO blade_role_scope(id,scope_category,scope_id,role_id) VALUES(?,2,?,?)",
                operator + 2,
                operator + 2,
                operator);
        assertEquals(
                List.of("•••• " + oid.substring(oid.length() - 4)),
                context.profile(admin, s.id()).accounts());
        assertTrue(
                context.profile(new Actor(tenant, admin.id(), true, true, "default", "1"), s.id())
                        .accounts()
                        .isEmpty());
        db.update("DELETE FROM blade_role_scope WHERE id=?", operator);
        assertEquals("", context.profile(admin, s.id()).email());
        assertEquals("123.00000001", context.choices(user, s.id()).get(0).amount());
        assertThrows(Problem.class, () -> context.choices(customer, s.id()));
        assertThrows(
                Problem.class,
                () -> context.profile(new Actor("else", "u:999", true, true), s.id()));
        assertThrows(Problem.class, () -> commit(() -> context.share(user, s.id(), "1", "wrong")));
        var message = commit(() -> context.share(user, s.id(), oid, "share1"));
        assertEquals("DEPOSIT", message.kind());
        assertFalse(message.body().contains("1234"));
        assertEquals(message, commit(() -> context.share(user, s.id(), oid, "share1")));
        assertEquals("WAITING", sessions.thread(user, s.id(), 0).session().state());
        assertEquals(oid, context.card(user, s.id(), message.seq()).id());
        assertEquals(1, context.profile(admin, s.id()).orders().size());
        assertEquals(1, desk.inbox(admin, "all", "D12345678", "", 0, null, "").size());
        var agent = new Actor(tenant, "u:998", true, false, "default", "21");
        assertTrue(desk.inbox(agent, "all", "D12345678", "", 0, null, "").isEmpty());
        assertThrows(Problem.class, () -> context.card(agent, s.id(), message.seq()));
        commit(() -> sessions.action(agent, s.id(), "claim", 1, null));
        assertTrue(desk.inbox(agent, "all", "D12345678", "", 0, null, "").isEmpty());
        assertTrue(context.profile(agent, s.id()).orders().isEmpty());
        assertThrows(Problem.class, () -> context.card(agent, s.id(), message.seq()));
    }
}
