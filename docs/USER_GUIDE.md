# BugZap User Guide

## 1. Getting started

1. Open http://localhost:5173 and click **Create an account**, or sign in with a demo account (see the README).
2. The **first** account in a new workspace becomes the **Admin**. Everyone else picks Developer, QA Tester or Project Manager when registering, and admins can change roles later in **Team**.
3. Your session renews itself in the background. If it can't (for example you were signed out elsewhere or your password changed), you are sent back to the sign-in page with a message.

## 2. Roles at a glance

| You are… | You can… |
|---|---|
| **Admin** | Everything: manage all projects, users and roles; deactivate accounts |
| **Project Manager** | Create projects; in projects you own or manage: edit, archive, manage members, delete issues, moderate comments, verify issues |
| **Developer** | Work in projects you belong to: report issues, edit issues you report or are assigned, move them through *In Progress → In Review*, comment, attach files |
| **QA Tester** | Everything a developer can, plus edit any issue in your projects and **Resolve / Close / Reopen** |

You only ever see projects you own or are a member of (admins see everything).

## 3. Dashboard

- **KPI cards** (click any card to open the matching filtered issue list): total projects, total / open / resolved issues, open critical issues, overdue issues and issues assigned to you.
- **Charts:** created vs resolved per day (switch between 7 / 30 / 90 days), issues by status and by priority, open workload per assignee, and progress per project.
- **Recent activity:** the latest changes across your projects; click an entry to open it.

## 4. Projects

- **Projects** shows cards with status, priority, member count, due date and a completion bar. Search, filter by status (choose *Archived* to see archived projects) and sort.
- **New project** (admins / PMs): name, optional key (auto-generated otherwise, e.g. *Mobile Banking App → MBA*), description, status, priority, start and due dates.
- **Project page** tabs:
  - **Overview:** description, progress and key facts.
  - **Issues:** the project's issues.
  - **Members:** add people, switch members between *Member* and *Manager*, or remove them (their open issues in the project become unassigned).
  - **Activity:** the project's audit trail.
- **Archive** makes a project read-only and hides it from the default list. **Restore** reverses this.
- **Delete** is only available for archived projects, to the owner or an admin, and asks you to type the project key.

## 5. Issues

### Creating an issue
**New issue** (sidebar, header or any project page). Choose the project and type, write a clear title, then add:
- priority (Critical → Low) and severity (Blocker → Trivial)
- assignee (only project members are listed) and due date
- for bugs: environment, steps to reproduce, expected result and actual result

Issues get a readable key such as **CP-12**.

### Finding issues
- **Global search** (top bar): type at least two characters to see matching issues as you type. Use ↑/↓ and Enter to open one, or press Enter to see all results.
- **Issues page:** search by title, description or key, and use the **Filters** panel (status, priority, severity, type, project, assignee, reporter, created date range), *Assigned to me* and *Overdue*. Click a column header to sort. The URL keeps your filters, so you can bookmark or share a view.

### Working on an issue
On an issue page you can:
- change the **status** with the action buttons or the status menu. You only see the moves you're allowed to make. Resolving or closing asks for an optional resolution note.
- reassign it from the **Assignee** dropdown
- **Edit** any field, or **Delete** it (project managers / admins)
- add **attachments** (images, PDF, text, logs, CSV, JSON, ZIP; up to 5 MB)
- discuss it in **Comments**: Ctrl+Enter posts, you can edit or delete your own comments, and edited comments are marked *(edited)*
- see every change in **History**

### Workflow

| From | You can move to |
|---|---|
| Open | In Progress, Closed |
| In Progress | Open, In Review |
| In Review | In Progress, Resolved *(QA / PM / Admin)* |
| Resolved | Closed *(QA / PM / Admin)*, Reopened |
| Closed | Reopened |
| Reopened | In Progress, Closed |

## 6. Kanban board

- Columns: **Open** (including reopened issues, marked with a badge), **In Progress**, **In Review**, **Resolved**, **Closed**.
- Drag a card by its handle (⋮⋮). While you drag, columns you can drop into stay highlighted and invalid ones fade.
- A drop is saved immediately. If the move isn't allowed (by the workflow or your role), the card snaps back and you see the reason.
- Drop a resolved or closed card on **Open** to reopen it.
- Filter by project, priority, assignee, type or text. Keyboard users can focus a handle, press Space, move with the arrow keys and press Space again to drop.

## 7. Notifications

The bell shows your unread count, which updates live. You are notified when:
- an issue is assigned to you
- someone comments on an issue you reported or are assigned
- the status of such an issue changes
- you are added to a project
- an issue assigned to you is due within two days or overdue

Click a notification to open it (this also marks it read), or use **Mark all as read**. Turn individual types on or off in **Settings → Notifications**.

## 8. Team and profiles

- **Team** lists everyone, with search and a role filter. Admins can also add users, change roles, and deactivate or reactivate accounts. Deactivated users can't sign in, but their history is kept.
- **Profile pages** show a person's open workload, how many issues they have resolved and reported, their projects and their recent activity.

## 9. Settings

- **Profile:** name, email, job title, avatar image URL
- **Password:** requires your current password; other sessions are signed out
- **Appearance:** Light, Dark or System (also available from the top-bar icon)
- **Notifications:** per-type on/off switches
