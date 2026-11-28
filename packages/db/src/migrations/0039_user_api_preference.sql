CREATE TABLE "user_api_preference" (
	"user_id" text PRIMARY KEY NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"locale" text DEFAULT 'pt-BR' NOT NULL,
	"email_notifications" boolean DEFAULT true NOT NULL,
	"whatsapp_notifications" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_api_preference" ADD CONSTRAINT "user_api_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "user_api_preference" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "user_api_preference_owner_policy" ON "user_api_preference"
  FOR ALL TO app_authenticated
  USING ("user_id" = NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  WITH CHECK ("user_id" = NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub');
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "user_api_preference" TO app_authenticated;
