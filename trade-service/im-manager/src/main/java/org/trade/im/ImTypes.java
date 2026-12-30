package org.trade.im;

import java.util.List;
import java.util.UUID;

final class ImTypes {
    private ImTypes() {}

    record Actor(
            String tenant,
            String id,
            boolean staff,
            boolean supervisor,
            String brand,
            String roles) {
        Actor(String tenant, String id, boolean staff, boolean supervisor, String brand) {
            this(tenant, id, staff, supervisor, brand, "");
        }

        Actor(String tenant, String id, boolean staff, boolean supervisor) {
            this(tenant, id, staff, supervisor, "default");
        }

        boolean guest() {
            return id.startsWith("g:");
        }
    }

    record Session(
            String id,
            String brand,
            String kind,
            String customer,
            String peer,
            String state,
            String agent,
            String language,
            int version,
            long seq,
            String reason,
            long updatedAt) {
        boolean participant(String actor) {
            return customer.equals(actor) || actor.equals(peer);
        }
    }

    record Attachment(String name, String mediaType, int size) {}

    record TransferTarget(
            String id,
            String name,
            String team,
            String status,
            int capacity,
            long active,
            boolean available) {}

    record Message(
            long seq,
            String author,
            String kind,
            String body,
            long createdAt,
            Attachment attachment,
            String authorName) {
        Message(
                long seq,
                String author,
                String kind,
                String body,
                long createdAt,
                Attachment attachment) {
            this(seq, author, kind, body, createdAt, attachment, "");
        }

        Message(long seq, String author, String kind, String body, long createdAt) {
            this(seq, author, kind, body, createdAt, null);
        }
    }

    record ThreadView(
            Session session,
            List<Message> messages,
            long readSeq,
            long otherReadSeq,
            String agentName,
            String team,
            long snoozedUntil) {}

    record Assistance(String summary, String reply, String source) {}

    record Participant(String id, boolean online, Session recent, String preview, long unread) {}

    record HistoryItem(
            @com.fasterxml.jackson.annotation.JsonUnwrapped Session session,
            String preview,
            String subject,
            long unread) {}

    record Article(String id, String question, String answer) {}

    record Rating(int score, String solved, String comment) {}

    record Note(String id, String author, String body, long createdAt) {}

    record PreviousResolution(
            int version, String agent, String resolution, long closedAt, Rating rating) {}

    record Detail(
            InboxItem item,
            List<Note> notes,
            Rating rating,
            List<Session> history,
            String resolution,
            List<String> teams,
            List<PreviousResolution> previousResolutions) {}

    record Feedback(
            String sessionId, String customerName, int score, String solved, String comment) {}

    record Alert(String sessionId, String customerName, long waitingSince, String priority) {}

    record Monitor(List<Feedback> ratings, List<Alert> alerts) {}

    record Metadata(String priority, List<String> labels, Long snoozedUntil, String team) {}

    record Policy(
            String brand,
            String title,
            String greeting,
            String hours,
            boolean autoAssign,
            boolean csat,
            int slaMinutes) {}

    record Staff(
            String id,
            String name,
            String status,
            int capacity,
            long active,
            String team,
            String publicName) {}

    record Assignment(String brand, String id, int capacity, String team, String publicName) {
        Assignment(String brand, String id, int capacity, String team) {
            this(brand, id, capacity, team, null);
        }
    }

    record Mention(String id, String name, String team) {}

    record Audit(
            String id, String actor, String action, String brand, String target, long createdAt) {}

    record Team(String name, long active) {}

    record Trend(String day, long received, long closed) {}

    record Contact(
            String id,
            String name,
            String brand,
            long sessions,
            Session last,
            String region,
            String agentName,
            String preview) {}

    record InboxItem(
            Session session,
            String preview,
            long unread,
            long waitingSince,
            String priority,
            List<String> labels,
            long snoozedUntil,
            String customerName,
            String agentName,
            String team,
            int slaMinutes) {}

    record AgentLoad(
            String id,
            String name,
            long active,
            long unanswered,
            long solved,
            String brand,
            String team,
            String status,
            int capacity) {}

    record Overview(
            long all,
            long waiting,
            long mine,
            long unanswered,
            long snoozed,
            long history,
            long overdue,
            long ratings,
            long satisfied,
            List<AgentLoad> agents,
            long mentions,
            List<Team> teams,
            List<Trend> trend,
            List<Trend> hourly,
            boolean supervisor) {}

    record Faq(
            String id,
            String language,
            String question,
            String answer,
            int revision,
            boolean published,
            String brand) {
        Faq(
                String id,
                String language,
                String question,
                String answer,
                int revision,
                boolean published) {
            this(id, language, question, answer, revision, published, "default");
        }
    }

    record Work(String id, String sessionId, String kind, long seq, int version, String lease) {}

    static String display(String name, String actor) {
        if (actor == null) return "";
        if (name == null || name.isBlank() || name.contains("@") || name.matches("[+0-9 ()-]+"))
            return actor.startsWith("g:")
                    ? actor.substring(0, Math.min(10, actor.length()))
                    : actor;
        return name.strip();
    }

    static String id() {
        return UUID.randomUUID().toString();
    }

    static long now() {
        return System.currentTimeMillis();
    }

    static class Problem extends RuntimeException {
        final int code;

        Problem(int code, String reason) {
            super(reason);
            this.code = code;
        }
    }

    static void require(boolean condition, int code, String reason) {
        if (!condition) throw new Problem(code, reason);
    }

    static String text(String value, int max) {
        require(value != null && !value.isBlank() && value.length() <= max, 400, "INVALID_INPUT");
        return value.strip();
    }

    static String language(String value) {
        return value != null && value.matches("[a-z]{2}(-[A-Z]{2})?") ? value : "en-US";
    }
}
