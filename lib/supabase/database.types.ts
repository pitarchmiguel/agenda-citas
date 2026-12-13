/**
 * Tipos de la base de datos. Reflejan supabase/migrations/*.sql.
 * Cuando tengas el proyecto Supabase creado puedes regenerarlos con `pnpm db:types`.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type AppointmentStatus = "pending" | "confirmed" | "cancelled" | "completed" | "no_show";
export type AppointmentSource = "panel" | "whatsapp" | "google" | "public";
export type ReminderStatus = "pending" | "processing" | "sent" | "failed" | "skipped";
export type MessageDirection = "in" | "out";
export type EventType =
  | "created"
  | "confirmed"
  | "rescheduled"
  | "cancelled"
  | "completed"
  | "no_show"
  | "reminder_sent"
  | "note";
export type EventActor = "staff" | "client" | "system";

type ProfileRow = {
  id: string;
  full_name: string;
  email: string | null;
  role: string;
  created_at: string;
};

type SettingsRow = {
  id: number;
  business_name: string;
  address: string | null;
  phone: string | null;
  timezone: string;
  opening_hours: Json;
  slot_minutes: number;
  reminder_offsets: number[];
  remind_only_unconfirmed: boolean;
  send_creation_message: boolean;
  google_calendar_id: string;
  updated_at: string;
};

type ServiceRow = {
  id: string;
  name: string;
  duration_minutes: number;
  price_cents: number | null;
  color: string;
  active: boolean;
  sort_order: number;
  created_at: string;
};

type ClientRow = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  notes: string | null;
  whatsapp_opt_in: boolean;
  created_at: string;
  updated_at: string;
};

type AppointmentRow = {
  id: string;
  client_id: string;
  service_id: string | null;
  staff_id: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  source: AppointmentSource;
  google_event_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type AppointmentEventRow = {
  id: string;
  appointment_id: string;
  type: EventType;
  actor: EventActor;
  actor_id: string | null;
  payload: Json;
  created_at: string;
};

type ReminderRow = {
  id: string;
  appointment_id: string;
  offset_minutes: number;
  send_at: string;
  status: ReminderStatus;
  wa_message_id: string | null;
  error: string | null;
  sent_at: string | null;
  created_at: string;
};

type MessageRow = {
  id: string;
  client_id: string | null;
  appointment_id: string | null;
  direction: MessageDirection;
  wa_message_id: string | null;
  template_name: string | null;
  body: string | null;
  status: string;
  error: string | null;
  delivered_at: string | null;
  read_at: string | null;
  created_at: string;
};

type GoogleTokensRow = {
  id: number;
  account_email: string | null;
  refresh_token_enc: string;
  access_token: string | null;
  expires_at: string | null;
  sync_token: string | null;
  channel_id: string | null;
  resource_id: string | null;
  channel_expires_at: string | null;
  updated_at: string;
};

type BlockedSlotRow = {
  id: string;
  google_event_id: string | null;
  title: string | null;
  starts_at: string;
  ends_at: string;
  all_day: boolean;
  source: "google" | "manual";
  created_by: string | null;
  created_at: string;
};

type RescheduleTokenRow = {
  id: string;
  appointment_id: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
};

type Generated<Row, Defaults extends keyof Row> = Omit<Row, Defaults> & Partial<Pick<Row, Defaults>>;

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Generated<ProfileRow, "full_name" | "email" | "role" | "created_at">;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      settings: {
        Row: SettingsRow;
        Insert: Partial<SettingsRow>;
        Update: Partial<SettingsRow>;
        Relationships: [];
      };
      services: {
        Row: ServiceRow;
        Insert: Generated<
          ServiceRow,
          "id" | "duration_minutes" | "price_cents" | "color" | "active" | "sort_order" | "created_at"
        >;
        Update: Partial<ServiceRow>;
        Relationships: [];
      };
      clients: {
        Row: ClientRow;
        Insert: Generated<ClientRow, "id" | "email" | "notes" | "whatsapp_opt_in" | "created_at" | "updated_at">;
        Update: Partial<ClientRow>;
        Relationships: [];
      };
      appointments: {
        Row: AppointmentRow;
        Insert: Generated<
          AppointmentRow,
          | "id"
          | "service_id"
          | "staff_id"
          | "status"
          | "source"
          | "google_event_id"
          | "notes"
          | "created_by"
          | "created_at"
          | "updated_at"
        >;
        Update: Partial<AppointmentRow>;
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_staff_id_fkey";
            columns: ["staff_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appointments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      appointment_events: {
        Row: AppointmentEventRow;
        Insert: Generated<AppointmentEventRow, "id" | "actor" | "actor_id" | "payload" | "created_at">;
        Update: Partial<AppointmentEventRow>;
        Relationships: [
          {
            foreignKeyName: "appointment_events_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
      reminders: {
        Row: ReminderRow;
        Insert: Generated<ReminderRow, "id" | "status" | "wa_message_id" | "error" | "sent_at" | "created_at">;
        Update: Partial<ReminderRow>;
        Relationships: [
          {
            foreignKeyName: "reminders_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: MessageRow;
        Insert: Generated<
          MessageRow,
          | "id"
          | "client_id"
          | "appointment_id"
          | "wa_message_id"
          | "template_name"
          | "body"
          | "status"
          | "error"
          | "delivered_at"
          | "read_at"
          | "created_at"
        >;
        Update: Partial<MessageRow>;
        Relationships: [
          {
            foreignKeyName: "messages_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
      google_tokens: {
        Row: GoogleTokensRow;
        Insert: Generated<
          GoogleTokensRow,
          | "id"
          | "account_email"
          | "access_token"
          | "expires_at"
          | "sync_token"
          | "channel_id"
          | "resource_id"
          | "channel_expires_at"
          | "updated_at"
        >;
        Update: Partial<GoogleTokensRow>;
        Relationships: [];
      };
      blocked_slots: {
        Row: BlockedSlotRow;
        Insert: Generated<BlockedSlotRow, "id" | "google_event_id" | "title" | "all_day" | "source" | "created_by" | "created_at">;
        Update: Partial<BlockedSlotRow>;
        Relationships: [];
      };
      reschedule_tokens: {
        Row: RescheduleTokenRow;
        Insert: Generated<RescheduleTokenRow, "id" | "used_at" | "created_at">;
        Update: Partial<RescheduleTokenRow>;
        Relationships: [
          {
            foreignKeyName: "reschedule_tokens_appointment_id_fkey";
            columns: ["appointment_id"];
            isOneToOne: false;
            referencedRelation: "appointments";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      google_connection: {
        Row: {
          account_email: string | null;
          channel_expires_at: string | null;
          updated_at: string;
          synced: boolean;
        };
        Relationships: [];
      };
    };
    Functions: {
      claim_due_reminders: {
        Args: { batch_size?: number };
        Returns: ReminderRow[];
      };
      is_staff: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
    Enums: {
      appointment_status: AppointmentStatus;
      appointment_source: AppointmentSource;
      reminder_status: ReminderStatus;
      message_direction: MessageDirection;
      event_type: EventType;
      event_actor: EventActor;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type Profile = Tables<"profiles">;
export type Settings = Tables<"settings">;
export type Service = Tables<"services">;
export type Client = Tables<"clients">;
export type Appointment = Tables<"appointments">;
export type AppointmentEvent = Tables<"appointment_events">;
export type Reminder = Tables<"reminders">;
export type Message = Tables<"messages">;
export type BlockedSlot = Tables<"blocked_slots">;

/** Horario semanal: clave 1..7 (lunes..domingo), lista de tramos [inicio, fin] en HH:mm. */
export type OpeningHours = Record<string, [string, string][]>;

/** Cita con cliente y servicio embebidos (forma que usan las vistas). */
export type AppointmentWithRelations = Appointment & { client: Client | null; service: Service | null };
