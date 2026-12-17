CREATE TABLE "report_merges" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer NOT NULL,
	"target_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "report_merges_source_id_unique" UNIQUE("source_id")
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"title_ar" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"description_ar" text DEFAULT '' NOT NULL,
	"category" text NOT NULL,
	"city" text NOT NULL,
	"location" text NOT NULL,
	"location_ar" text DEFAULT '' NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"upvotes" integer DEFAULT 0 NOT NULL,
	"photos" text[] DEFAULT '{}' NOT NULL,
	"repair_photos" text[] DEFAULT '{}' NOT NULL,
	"urgent" boolean DEFAULT false NOT NULL,
	"merged_into_id" integer,
	"merged_at" timestamp with time zone,
	"creation_key" text,
	"creation_fingerprint" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_votes" (
	"report_id" integer NOT NULL,
	"voter" text NOT NULL,
	CONSTRAINT "report_votes_report_id_voter_pk" PRIMARY KEY("report_id","voter")
);
--> statement-breakpoint
CREATE TABLE "early_access_signups" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report_merges" ADD CONSTRAINT "report_merges_source_id_reports_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_merges" ADD CONSTRAINT "report_merges_target_id_reports_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_merged_into_id_reports_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_votes" ADD CONSTRAINT "report_votes_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reports_location_idx" ON "reports" USING btree ("lat","lng");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_creation_key_idx" ON "reports" USING btree ("creation_key");--> statement-breakpoint
CREATE UNIQUE INDEX "early_access_email_idx" ON "early_access_signups" USING btree ("email");