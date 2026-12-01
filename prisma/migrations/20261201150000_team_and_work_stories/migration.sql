-- CreateTable
CREATE TABLE "TeamMember" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "bio" TEXT,
    "photo" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkStory" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "destination" TEXT,
    "description" TEXT NOT NULL,
    "photo" TEXT NOT NULL,
    "tripDate" DATE,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkStory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamMember_isPublished_order_idx" ON "TeamMember"("isPublished", "order");

-- CreateIndex
CREATE INDEX "WorkStory_isPublished_tripDate_idx" ON "WorkStory"("isPublished", "tripDate");


-- Row level security keeps the Data API away from these tables. The only thing
-- allowed through is reading what is published, because this is public website content.
ALTER TABLE "TeamMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WorkStory" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "published team members are public" ON "TeamMember" FOR SELECT USING ("isPublished");
CREATE POLICY "published work stories are public" ON "WorkStory" FOR SELECT USING ("isPublished");
