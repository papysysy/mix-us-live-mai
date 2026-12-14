export type SessionState = "waiting" | "running" | "results" | "finished";

export type GameSession = {
  id: string;
  session_code: string;
  question_order: number[];
  state: SessionState;
  question_index: number;
  question_started_at: string | null;
  question_ends_at: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  updated_at: string;
};

export type Participant = {
  id: string;
  session_id: string;
  nickname: string;
  joined_at: string;
};

export type Answer = {
  id: number;
  session_id: string;
  participant_id: string;
  question_index: number;
  choice: 0 | 1 | null;
  status: "answered" | "missing";
  answered_at: string | null;
  response_ms: number | null;
  created_at: string;
};

export type GroupAssignment = {
  participant_id: string;
  group_number: number;
  nickname: string;
};

export type Reaction = {
  id: number;
  session_id: string;
  emoji: "👍" | "👎" | "💩" | "‼️" | "✅" | "🤷" | "🤣";
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      game_sessions: {
        Row: GameSession;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      participants: {
        Row: Participant;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      answers: {
        Row: Answer;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      group_assignments: {
        Row: Omit<GroupAssignment, "nickname"> & {
          session_id: string;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      reactions: {
        Row: Reaction;
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      get_server_time: {
        Args: Record<string, never>;
        Returns: string;
      };
      send_reaction: {
        Args: { p_session_id: string; p_emoji: string };
        Returns: string;
      };
      find_game_session_by_code: {
        Args: { p_code: string };
        Returns: string | null;
      };
      is_organizer: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      create_game_session: {
        Args: { p_question_count: number };
        Returns: string;
      };
      join_game_session: {
        Args: { p_session_id: string; p_nickname: string };
        Returns: string;
      };
      start_game_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
      advance_game_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
      submit_answer: {
        Args: {
          p_session_id: string;
          p_question_index: number;
          p_choice: number;
        };
        Returns: string;
      };
      create_groups: {
        Args: { p_session_id: string };
        Returns: number;
      };
      end_game_session_early: {
        Args: { p_session_id: string };
        Returns: string;
      };
      finish_game_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
      reset_game_session: {
        Args: { p_session_id: string };
        Returns: string;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
