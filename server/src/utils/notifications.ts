import { execute } from './db.js'
import type { RowDataPacket } from 'mysql2'

interface CreateNotificationInput {
  recipientUserId: number
  ticketId?: number | null
  type: string
  title: string
  message: string
}

export async function createNotification(
  input: CreateNotificationInput,
): Promise<void> {
  try {
    await execute(
      `INSERT INTO notifications
       (recipient_user_id, ticket_id, notification_type, title, message)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.recipientUserId,
        input.ticketId ?? null,
        input.type,
        input.title,
        input.message,
      ],
    )
  } catch (error) {
    console.error('Create notification error:', error)
  }
}

export async function getMasterUserIds(
  db: { execute: (query: string, values?: any[]) => Promise<any> },
  excludeUserId?: number
): Promise<number[]> {
  const [rows] = await db.execute(
    `SELECT id FROM users WHERE role = 'master' AND is_active = 1`
  )
  return (rows as RowDataPacket[])
    .map((r) => Number(r.id))
    .filter((id) => id !== excludeUserId)
}