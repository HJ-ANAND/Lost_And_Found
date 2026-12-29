# Notification System (Backend)

## Overview

The notification system ensures that users are alerted whenever a potential match is found for their lost/found item, or when they receive a new chat message.

## Libraries Used

- **`nodemailer`**: The standard Node.js module used to send transactional emails via SMTP.
- **`socket.io`**: Used for real-time in-app notifications.

## How it Works

1. **In-App Notifications:**
   - When a match is triggered, the matching service creates a Notification record in MongoDB for both users.
   - The dashboard initially loads notifications and refreshes them every 10 seconds while open, so a match created from another device appears without requiring a manual refresh.
   - Match messages distinguish the recipient's lost item from their found item and identify the other user's report. Selecting a match notification marks it as read and takes the user to the related potential match on the dashboard.

2. **Email Notifications (Nodemailer / n8n plans):**
   - For high-confidence matches, `emailService.js` (powered by Nodemailer) compiles an HTML email detailing the match and encouraging the user to log in and chat.
   - _Future Architecture:_ There are plans to integrate **n8n** (a workflow automation tool) to listen to database webhooks and dispatch emails automatically, decoupling the heavy email-sending logic from the main Express server.
