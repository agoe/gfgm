CREATE SCHEMA "gfgm";
--> statement-breakpoint
CREATE TYPE "gfgm"."mengenbereich" AS ENUM('lt_1', '1_to_10', 'gt_10');--> statement-breakpoint
CREATE TABLE "gfgm"."member" (
	"user_id" text NOT NULL,
	"organization_id" text NOT NULL,
	"role" varchar(32) DEFAULT 'member' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_user_id_organization_id_pk" PRIMARY KEY("user_id","organization_id")
);
--> statement-breakpoint
CREATE TABLE "gfgm"."organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" varchar(64) NOT NULL,
	"logo" text,
	"metadata" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"platform_role" varchar(16),
	"organization_id" text,
	"meta" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."abteilung" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."arbeitsbereich" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"standort_id" text,
	"abteilung_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."gefahrstoff" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"stamm_id" text NOT NULL,
	"handelsname" text,
	"hersteller" text,
	"lagerort" text,
	"mengenbereich" "gfgm"."mengenbereich" NOT NULL,
	"current_sdb_id" text,
	"sdb_stand" varchar(10),
	"notizen" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."gefahrstoff_arbeitsbereich" (
	"gefahrstoff_id" text NOT NULL,
	"arbeitsbereich_id" text NOT NULL,
	CONSTRAINT "gefahrstoff_arbeitsbereich_gefahrstoff_id_arbeitsbereich_id_pk" PRIMARY KEY("gefahrstoff_id","arbeitsbereich_id")
);
--> statement-breakpoint
CREATE TABLE "gfgm"."gefahrstoff_stamm" (
	"id" text PRIMARY KEY NOT NULL,
	"bezeichnung" text NOT NULL,
	"cas_nummer" varchar(32),
	"eg_nummer" varchar(32),
	"piktogramme" text[] DEFAULT '{}' NOT NULL,
	"h_saetze" text[] DEFAULT '{}' NOT NULL,
	"p_saetze" text[] DEFAULT '{}' NOT NULL,
	"signalwort" varchar(16),
	"gefahrenklassen" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."standort" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gfgm"."docman_document" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"kind" varchar(32) DEFAULT 'generic' NOT NULL,
	"subject_id" text,
	"title" text NOT NULL,
	"description" text,
	"document_date" varchar(10),
	"filename" text NOT NULL,
	"mime_type" varchar(128) NOT NULL,
	"size_bytes" text NOT NULL,
	"storage_path" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "gfgm"."member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "gfgm"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."user" ADD CONSTRAINT "user_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."abteilung" ADD CONSTRAINT "abteilung_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."arbeitsbereich" ADD CONSTRAINT "arbeitsbereich_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."arbeitsbereich" ADD CONSTRAINT "arbeitsbereich_standort_id_standort_id_fk" FOREIGN KEY ("standort_id") REFERENCES "gfgm"."standort"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."arbeitsbereich" ADD CONSTRAINT "arbeitsbereich_abteilung_id_abteilung_id_fk" FOREIGN KEY ("abteilung_id") REFERENCES "gfgm"."abteilung"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."gefahrstoff" ADD CONSTRAINT "gefahrstoff_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."gefahrstoff" ADD CONSTRAINT "gefahrstoff_stamm_id_gefahrstoff_stamm_id_fk" FOREIGN KEY ("stamm_id") REFERENCES "gfgm"."gefahrstoff_stamm"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."gefahrstoff" ADD CONSTRAINT "gefahrstoff_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "gfgm"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."gefahrstoff_arbeitsbereich" ADD CONSTRAINT "gefahrstoff_arbeitsbereich_gefahrstoff_id_gefahrstoff_id_fk" FOREIGN KEY ("gefahrstoff_id") REFERENCES "gfgm"."gefahrstoff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."gefahrstoff_arbeitsbereich" ADD CONSTRAINT "gefahrstoff_arbeitsbereich_arbeitsbereich_id_arbeitsbereich_id_fk" FOREIGN KEY ("arbeitsbereich_id") REFERENCES "gfgm"."arbeitsbereich"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."standort" ADD CONSTRAINT "standort_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."docman_document" ADD CONSTRAINT "docman_document_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "gfgm"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gfgm"."docman_document" ADD CONSTRAINT "docman_document_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "gfgm"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_user_idx" ON "gfgm"."member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "member_organization_idx" ON "gfgm"."member" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_uidx" ON "gfgm"."organization" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_uidx" ON "gfgm"."user" USING btree ("email");--> statement-breakpoint
CREATE INDEX "user_organization_idx" ON "gfgm"."user" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "abteilung_org_name_uidx" ON "gfgm"."abteilung" USING btree ("organization_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "arbeitsbereich_org_name_uidx" ON "gfgm"."arbeitsbereich" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "arbeitsbereich_standort_idx" ON "gfgm"."arbeitsbereich" USING btree ("standort_id");--> statement-breakpoint
CREATE INDEX "arbeitsbereich_abteilung_idx" ON "gfgm"."arbeitsbereich" USING btree ("abteilung_id");--> statement-breakpoint
CREATE INDEX "gefahrstoff_org_idx" ON "gfgm"."gefahrstoff" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "gefahrstoff_stamm_idx" ON "gfgm"."gefahrstoff" USING btree ("stamm_id");--> statement-breakpoint
CREATE INDEX "gefahrstoff_arbeitsbereich_arb_idx" ON "gfgm"."gefahrstoff_arbeitsbereich" USING btree ("arbeitsbereich_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gefahrstoff_stamm_cas_uidx" ON "gfgm"."gefahrstoff_stamm" USING btree ("cas_nummer") WHERE "gfgm"."gefahrstoff_stamm"."cas_nummer" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "gefahrstoff_stamm_bezeichnung_idx" ON "gfgm"."gefahrstoff_stamm" USING btree ("bezeichnung");--> statement-breakpoint
CREATE UNIQUE INDEX "standort_org_name_uidx" ON "gfgm"."standort" USING btree ("organization_id","name");--> statement-breakpoint
CREATE INDEX "docman_document_org_idx" ON "gfgm"."docman_document" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "docman_document_kind_idx" ON "gfgm"."docman_document" USING btree ("organization_id","kind");--> statement-breakpoint
CREATE INDEX "docman_document_subject_idx" ON "gfgm"."docman_document" USING btree ("organization_id","kind","subject_id");