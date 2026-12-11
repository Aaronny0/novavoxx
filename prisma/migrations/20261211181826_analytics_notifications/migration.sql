-- CreateEnum
CREATE TYPE "SiteEventType" AS ENUM ('PAGEVIEW', 'CLICK', 'LOGIN');

-- CreateTable
CREATE TABLE "site_events" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" "SiteEventType" NOT NULL,
    "visitorId" TEXT,
    "userId" UUID,
    "email" TEXT,
    "ip" TEXT,
    "country" CHAR(2),
    "region" TEXT,
    "city" TEXT,
    "browser" TEXT,
    "os" TEXT,
    "device" TEXT,
    "userAgent" TEXT,
    "path" TEXT,
    "referrer" TEXT,
    "target" TEXT,
    "foreign" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "site_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_notifications" (
    "id" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "link" TEXT,
    "data" JSONB,
    "readAt" TIMESTAMPTZ,

    CONSTRAINT "admin_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "site_events_createdAt_idx" ON "site_events"("createdAt");

-- CreateIndex
CREATE INDEX "site_events_country_createdAt_idx" ON "site_events"("country", "createdAt");

-- CreateIndex
CREATE INDEX "site_events_foreign_createdAt_idx" ON "site_events"("foreign", "createdAt");

-- CreateIndex
CREATE INDEX "site_events_visitorId_createdAt_idx" ON "site_events"("visitorId", "createdAt");

-- CreateIndex
CREATE INDEX "admin_notifications_readAt_createdAt_idx" ON "admin_notifications"("readAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");
