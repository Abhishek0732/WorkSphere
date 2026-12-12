package com.worksphere.notification.service;

import com.worksphere.notification.entity.Notification;
import com.worksphere.task.entity.Task;
import com.worksphere.task.entity.TaskWatcher;
import com.worksphere.task.repository.TaskRepository;
import com.worksphere.task.repository.TaskWatcherRepository;
import com.worksphere.user.entity.User;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Periodically notifies assignees and watchers about upcoming or overdue task deadlines.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class DueDateReminderScheduler {

    private final TaskRepository taskRepository;
    private final TaskWatcherRepository watcherRepository;
    private final NotificationService notificationService;

    @Scheduled(fixedDelay = 300_000L, initialDelay = 30_000L)
    @Transactional
    public void sendDueDateReminders() {
        Instant now = Instant.now();
        Instant cutoff = now.plus(24, ChronoUnit.HOURS);
        List<Task> tasks = taskRepository.findTasksNeedingDueReminder(cutoff);
        if (tasks.isEmpty()) {
            return;
        }

        for (Task task : tasks) {
            boolean overdue = task.getDueDate().isBefore(now);
            String title = overdue
                    ? "Overdue task: \"" + task.getTitle() + "\""
                    : "Due soon: \"" + task.getTitle() + "\"";
            String message = (overdue ? "Deadline has passed" : "Due within 24 hours")
                    + " • Project: " + task.getProject().getName();

            Set<UUID> recipients = new HashSet<>();
            User assignee = task.getAssignee();
            if (assignee != null && recipients.add(assignee.getId())) {
                notificationService.sendNotification(assignee, title, message, "TASK_DUE_SOON", task.getId());
            }

            for (TaskWatcher w : watcherRepository.findAllByTaskIdWithUser(task.getId())) {
                if (w.getUser() != null && recipients.add(w.getUser().getId())) {
                    notificationService.sendNotification(w.getUser(), title, message, "TASK_DUE_SOON", task.getId());
                }
            }

            task.setDueReminderSent(true);
            taskRepository.save(task);
        }
        log.debug("Processed {} due-date reminders", tasks.size());
    }
}
