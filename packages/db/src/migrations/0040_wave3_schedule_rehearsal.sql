CREATE TABLE "rehearsal_attendance" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"event_id" text NOT NULL,
	"person_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"marked_by_user_id" text,
	"marked_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_assignment_response" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"assignment_id" text NOT NULL,
	"person_id" text NOT NULL,
	"status" text NOT NULL,
	"note" text,
	"responded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "schedule_substitution_request" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"assignment_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"candidate_person_id" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"response_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp
);
--> statement-breakpoint
ALTER TABLE "rehearsal_attendance" ADD CONSTRAINT "rehearsal_attendance_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsal_attendance" ADD CONSTRAINT "rehearsal_attendance_event_id_event_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsal_attendance" ADD CONSTRAINT "rehearsal_attendance_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rehearsal_attendance" ADD CONSTRAINT "rehearsal_attendance_marked_by_user_id_user_id_fk" FOREIGN KEY ("marked_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignment_response" ADD CONSTRAINT "schedule_assignment_response_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignment_response" ADD CONSTRAINT "schedule_assignment_response_assignment_id_schedule_assignment_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."schedule_assignment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_assignment_response" ADD CONSTRAINT "schedule_assignment_response_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_substitution_request" ADD CONSTRAINT "schedule_substitution_request_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_substitution_request" ADD CONSTRAINT "schedule_substitution_request_assignment_id_schedule_assignment_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."schedule_assignment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_substitution_request" ADD CONSTRAINT "schedule_substitution_request_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule_substitution_request" ADD CONSTRAINT "schedule_substitution_request_candidate_person_id_person_id_fk" FOREIGN KEY ("candidate_person_id") REFERENCES "public"."person"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rehearsal_attendance_org_event_idx" ON "rehearsal_attendance" USING btree ("organization_id","event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rehearsal_attendance_event_person_uidx" ON "rehearsal_attendance" USING btree ("organization_id","event_id","person_id");--> statement-breakpoint
CREATE INDEX "schedule_response_org_idx" ON "schedule_assignment_response" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_response_assignment_person_uidx" ON "schedule_assignment_response" USING btree ("organization_id","assignment_id","person_id");--> statement-breakpoint
CREATE INDEX "schedule_substitution_org_idx" ON "schedule_substitution_request" USING btree ("organization_id");--> statement-breakpoint
ALTER TABLE "rehearsal_attendance" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "rehearsal_attendance_org_policy" ON "rehearsal_attendance"
  FOR ALL TO app_authenticated
  USING ("organization_id" IN (SELECT current_user_org_ids()))
  WITH CHECK ("organization_id" IN (SELECT current_user_org_ids()));--> statement-breakpoint
ALTER TABLE "schedule_assignment_response" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "schedule_response_org_policy" ON "schedule_assignment_response"
  FOR ALL TO app_authenticated
  USING ("organization_id" IN (SELECT current_user_org_ids()))
  WITH CHECK ("organization_id" IN (SELECT current_user_org_ids()));--> statement-breakpoint
ALTER TABLE "schedule_substitution_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "schedule_substitution_org_policy" ON "schedule_substitution_request"
  FOR ALL TO app_authenticated
  USING ("organization_id" IN (SELECT current_user_org_ids()))
  WITH CHECK ("organization_id" IN (SELECT current_user_org_ids()));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "rehearsal_attendance", "schedule_assignment_response", "schedule_substitution_request" TO app_authenticated;
