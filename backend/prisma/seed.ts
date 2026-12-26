import "../src/lib/env";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_CANCELLATION_POLICY,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
  DEFAULT_HERO_CONTENT,
} from "../src/lib/constants";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CoWorkMysore database...");

  // 1. Admin Users (Owner & Staff)
  const ownerEmail = (
    process.env.ADMIN_SEED_EMAIL ||
    process.env.CONTACT_EMAIL ||
    "owner@coworkmysore.com"
  ).toLowerCase();
  const ownerPassword =
    process.env.ADMIN_SEED_PASSWORD || "ChangeMe@Mysore2026";
  const ownerHash = await bcrypt.hash(ownerPassword, 12);

  await prisma.adminUser.upsert({
    where: { email: ownerEmail },
    update: {
      name: "CoWorkMysore Owner",
      role: "OWNER",
      isActive: true,
    },
    create: {
      name: "CoWorkMysore Owner",
      email: ownerEmail,
      passwordHash: ownerHash,
      role: "OWNER",
      isActive: true,
    },
  });

  const staffHash = await bcrypt.hash("Staff@Mysore2026", 12);
  await prisma.adminUser.upsert({
    where: { email: "desk@coworkmysore.com" },
    update: {},
    create: {
      name: "Front Desk Staff",
      email: "desk@coworkmysore.com",
      passwordHash: staffHash,
      role: "STAFF",
      isActive: true,
    },
  });

  // 2. Spaces (Meeting Room + Coworking Hall)
  await prisma.space.upsert({
    where: { slug: "executive-meeting-room" },
    update: {
      name: "Executive 7-Seater Meeting Room",
      nameKn: "7 ಆಸನಗಳ ಎಕ್ಸಿಕ್ಯೂಟಿವ್ ಮೀಟಿಂಗ್ ರೂಮ್",
      type: "MEETING_ROOM",
      capacity: 7,
      hourlyRatePaise: 20000,
      halfDayRatePaise: 80000,
      fullDayRatePaise: 240000,
      images: ["/images/uploaded-workspace-2.png", "/images/uploaded-workspace-1.png"],
      amenities: [
        "Wall-Mounted Projector Screen",
        "High-Speed Fiber Wi-Fi",
        "7 Ergonomic Mesh Chairs",
        "Wooden Conference Table",
        "Glass Partition & AC",
        "Whiteboard & Markers",
        "Complimentary Water & Tea/Coffee Option",
      ],
    },
    create: {
      slug: "executive-meeting-room",
      name: "Executive 7-Seater Meeting Room",
      nameKn: "7 ಆಸನಗಳ ಎಕ್ಸಿಕ್ಯೂಟಿವ್ ಮೀಟಿಂಗ್ ರೂಮ್",
      type: "MEETING_ROOM",
      tagline:
        "Acoustic glass-partitioned boardroom with projector screen & ergonomic seating",
      taglineKn:
        "ಪ್ರೊಜೆಕ್ಟರ್ ಪರದೆ ಮತ್ತು ಆರಾಮದಾಯಕ ಆಸನಗಳೊಂದಿಗೆ ಶಬ್ದರಹಿತ ಮೀಟಿಂಗ್ ರೂಮ್",
      description:
        "Host client pitches, team sprints, interviews, and workshops in our sunlit 7-seater meeting room in Saraswathipuram. Features a solid wood conference table, 7 high-back ergonomic chairs, wall-mounted projector screen, frosted glass privacy partition, split AC, and dedicated power outlets.",
      descriptionKn:
        "ಸರಸ್ವತಿಪುರಂನಲ್ಲಿರುವ ನಮ್ಮ 7 ಆಸನಗಳ ಮೀಟಿಂಗ್ ರೂಮ್‌ನಲ್ಲಿ ಕ್ಲೈಂಟ್ ಸಭೆಗಳು, ತಂಡದ ಚರ್ಚೆಗಳು ಮತ್ತು ಕಾರ್ಯಾಗಾರಗಳನ್ನು ನಡೆಸಿ. ಮರದ ಕಾನ್ಫರೆನ್ಸ್ ಟೇಬಲ್, ಪ್ರೊಜೆಕ್ಟರ್ ಪರದೆ, ಎಸಿ ಮತ್ತು ಹೈ-ಸ್ಪೀಡ್ ವೈ-ಫೈ ಲಭ್ಯವಿದೆ.",
      capacity: 7,
      hourlyRatePaise: 20000,
      halfDayRatePaise: 80000,
      fullDayRatePaise: 240000,
      peakMultiplier: 1.0,
      peakStartHour: 10,
      peakEndHour: 18,
      openHour: 9,
      closeHour: 21,
      amenities: [
        "Wall-Mounted Projector Screen",
        "High-Speed Fiber Wi-Fi",
        "7 Ergonomic Mesh Chairs",
        "Wooden Conference Table",
        "Glass Partition & AC",
        "Whiteboard & Markers",
        "Complimentary Water & Tea/Coffee Option",
      ],
      rules: [
        "Available Mon–Sun from 9:00 AM to 9:00 PM.",
        "Please arrive 5 minutes prior to your slot for AV setup.",
        "Keep noise levels respectful of adjacent coworking members.",
        "Free cancellation up to 24 hrs prior; 50% refund 4–24 hrs prior.",
      ],
      images: ["/images/meeting-room.jpg", "/images/coworking-hall.jpg"],
      isActive: true,
      sortOrder: 3,
    },
  });

  await prisma.space.upsert({
    where: { slug: "coworking-hall-desk" },
    update: {
      name: "Hot Desk",
      nameKn: "ಹಾಟ್ ಡೆಸ್ಕ್",
      type: "COWORKING_HALL",
      capacity: 14,
      hourlyRatePaise: 10000,
      halfDayRatePaise: 25000,
      fullDayRatePaise: 40000,
      images: ["/images/coworking-hall.jpg", "/images/meeting-room.jpg"],
      isActive: true,
      sortOrder: 1,
      amenities: [
        "Marble Work Counter & Power Sockets",
        "Ergonomic Headrest Chairs",
        "High-Speed Fiber Wi-Fi",
        "Air Conditioning & Ambient Lighting",
        "Tea & Coffee Bar",
      ],
    },
    create: {
      slug: "coworking-hall-desk",
      name: "Hot Desk",
      nameKn: "ಹಾಟ್ ಡೆಸ್ಕ್",
      type: "COWORKING_HALL",
      tagline:
        "Flexible seat along our sunlit marble coworking counter in Saraswathipuram",
      taglineKn:
        "ಆರಾಮದಾಯಕ ಕುರ್ಚಿಗಳು, ಒಳಾಂಗಣ ಸಸ್ಯಗಳು ಮತ್ತು ಬೆಚ್ಚಗಿನ ಬೆಳಕಿನೊಂದಿಗೆ ಮಾರ್ಬಲ್ ವರ್ಕ್ ಕೌಂಟರ್",
      description:
        "Plug in and get into deep flow at our signature coworking hall on 1st Main Road, Saraswathipuram. Designed with a sleek marble work counter, supportive headrest ergonomic chairs, warm architectural LED strips, indoor plants, and uninterrupted fiber Wi-Fi.",
      descriptionKn:
        "ಸರಸ್ವತಿಪುರಂ 1ನೇ ಮುಖ್ಯ ರಸ್ತೆಯಲ್ಲಿರುವ ನಮ್ಮ ಪ್ರಶಾಂತ ಕೋವರ್ಕಿಂಗ್ ಹಾಲ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಕೆಲಸವನ್ನು ಆರಂಭಿಸಿ. ವೇಗದ ಇಂಟರ್ನೆಟ್, ಪವರ್ ಬ್ಯಾಕಪ್ ಮತ್ತು ಆರಾಮದಾಯಕ ಆಸನಗಳು ಲಭ್ಯವಿದೆ.",
      capacity: 14,
      hourlyRatePaise: 10000,
      halfDayRatePaise: 25000,
      fullDayRatePaise: 40000,
      peakMultiplier: 1.0,
      peakStartHour: 10,
      peakEndHour: 18,
      openHour: 9,
      closeHour: 21,
      amenities: [
        "Marble Work Counter & Power Sockets",
        "Ergonomic Headrest Chairs",
        "High-Speed Fiber Wi-Fi",
        "Air Conditioning & Ambient Lighting",
        "Tea & Coffee Bar",
      ],
      rules: [
        "Open Mon–Sun from 9:00 AM to 9:00 PM.",
        "Use headphones for video calls in the shared hall.",
        "Valid government ID required on first check-in.",
        "Desks are allocated on arrival for Hot Desk passes.",
      ],
      images: ["/images/coworking-hall.jpg", "/images/meeting-room.jpg"],
      isActive: true,
      sortOrder: 1,
    },
  });

  await prisma.space.upsert({
    where: { slug: "dedicated-desk" },
    update: {
      name: "Dedicated Desk",
      nameKn: "ಡೆಡಿಕೇಟೆಡ್ ಡೆಸ್ಕ್",
      type: "COWORKING_HALL",
      capacity: 6,
      hourlyRatePaise: 15000,
      halfDayRatePaise: 35000,
      fullDayRatePaise: 60000,
      images: ["/images/coworking-hall.jpg", "/images/meeting-room.jpg"],
      isActive: true,
      sortOrder: 2,
    },
    create: {
      slug: "dedicated-desk",
      name: "Dedicated Desk",
      nameKn: "ಡೆಡಿಕೇಟೆಡ್ ಡೆಸ್ಕ್",
      type: "COWORKING_HALL",
      tagline:
        "Reserved personal workstation with steady daily comfort and power",
      taglineKn: "ದೈನಂದಿನ ಕೆಲಸಕ್ಕಾಗಿ ಮೀಸಲಾದ ವೈಯಕ್ತಿಕ ಡೆಸ್ಕ್",
      description:
        "Claim your dedicated personal desk in our quiet Saraswathipuram hall with ergonomic seating, high-speed fiber Wi-Fi, drinking water, tea/coffee, and uninterrupted power backup.",
      descriptionKn:
        "ಸರಸ್ವತಿಪುರಂ ಹಾಲ್‌ನಲ್ಲಿ ನಿಮ್ಮದೇ ಆದ ಮೀಸಲಾದ ಡೆಸ್ಕ್ ಪಡೆಯಿರಿ.",
      capacity: 6,
      hourlyRatePaise: 15000,
      halfDayRatePaise: 35000,
      fullDayRatePaise: 60000,
      peakMultiplier: 1.0,
      peakStartHour: 10,
      peakEndHour: 18,
      openHour: 9,
      closeHour: 21,
      amenities: [
        "Reserved Personal Workstation",
        "Ergonomic Headrest Chair",
        "High-Speed Fiber Wi-Fi",
        "Power Backup & Tea/Coffee",
      ],
      rules: [
        "Open Mon–Sun from 9:00 AM to 9:00 PM.",
        "Assigned desk reserved for your booked session.",
      ],
      images: ["/images/coworking-hall.jpg", "/images/meeting-room.jpg"],
      isActive: true,
      sortOrder: 2,
    },
  });

  // 3. Coworking membership
  const plans = [
    {
      slug: "coworking-monthly",
      name: "14+ Seat Coworking — Monthly",
      nameKn: "14+ ಆಸನಗಳ ಕೋವರ್ಕಿಂಗ್ — ಮಾಸಿಕ",
      category: "HOT_DESK" as const,
      billingCycle: "MONTHLY" as const,
      durationDays: 30,
      pricePaise: 99900,
      description:
        "Monthly access to the 14+ seat coworking hall in Mysuru city centre.",
      descriptionKn:
        "ಮೈಸೂರು ನಗರ ಕೇಂದ್ರದಲ್ಲಿರುವ ಕೋವರ್ಕಿಂಗ್ ಹಾಲ್‌ಗೆ ಮಾಸಿಕ ಪ್ರವೇಶ.",
      features: [
        "30 days of coworking access",
        "14+ seats in a bright, professionally designed hall",
        "High-speed fiber Wi-Fi",
        "Ergonomic seating",
      ],
      featuresKn: [
        "30 ದಿನಗಳ ಕೋವರ್ಕಿಂಗ್ ಪ್ರವೇಶ",
        "ವೇಗದ ವೈ-ಫೈ",
        "ಆರಾಮದಾಯಕ ಆಸನ",
      ],
      isPopular: true,
      sortOrder: 1,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      update: plan,
      create: plan,
    });
  }
  await prisma.plan.updateMany({
    where: { slug: { not: "coworking-monthly" } },
    data: { isActive: false },
  });

  // 4. Add-ons
  const addons = [
    {
      slug: "extra-hour",
      name: "Buffer / Extra 1 Hour",
      nameKn: "ಹೆಚ್ಚುವರಿ 1 ಗಂಟೆ",
      description: "Extend your meeting room or desk buffer by 1 extra hour.",
      pricePaise: 20000,
      unitLabel: "per booking",
      sortOrder: 1,
    },
    {
      slug: "tea-coffee-service",
      name: "Artisanal Tea & Filter Coffee Tray",
      nameKn: "ಚಹಾ ಮತ್ತು ಫಿಲ್ಟರ್ ಕಾಫಿ ಸೇವೆ",
      description: "Freshly brewed filter coffee & masala chai served for your team.",
      pricePaise: 15000, // Rs. 150
      unitLabel: "per serving set",
      sortOrder: 2,
    },
    {
      slug: "whiteboard-kit",
      name: "Whiteboard Markers & Flipchart Kit",
      nameKn: "ವೈಟ್‌ಬೋರ್ಡ್ ಮಾರ್ಕರ್ ಕಿಟ್",
      description: "Fresh 4-color markers, duster & sticky notes for workshops.",
      pricePaise: 10000, // Rs. 100
      unitLabel: "per session",
      sortOrder: 3,
    },
  ];

  for (const addon of addons) {
    await prisma.addon.upsert({
      where: { slug: addon.slug },
      update: addon,
      create: addon,
    });
  }

  // 5. Coupons
  await prisma.coupon.upsert({
    where: { code: "MYSURU10" },
    update: {},
    create: {
      code: "MYSURU10",
      description: "10% launch discount on rooms & plans (up to Rs. 500)",
      discountType: "PERCENT",
      discountValue: 10,
      minOrderPaise: 40000,
      maxDiscountPaise: 50000,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "FIRST200" },
    update: {},
    create: {
      code: "FIRST200",
      description: "Flat Rs. 200 off on bookings Rs. 1,000+",
      discountType: "FLAT",
      discountValue: 20000,
      minOrderPaise: 100000,
      isActive: true,
    },
  });

  // 6. Seed Testimonials / Reviews
  const existingReviews = await prisma.review.count();
  if (existingReviews === 0) {
    await prisma.review.createMany({
      data: [
        {
          authorName: "Raghavendra Kulkarni",
          authorRole: "Founder, Mysuru Tech Studio",
          rating: 5,
          comment:
            "Booked the 7-seater meeting room for a full-day client workshop. The projector setup, acoustic privacy, and Saraswathipuram location made everything effortless.",
          isPublished: true,
        },
        {
          authorName: "Ananya Deshpande",
          authorRole: "Remote Product Designer",
          rating: 5,
          comment:
            "Hands down the cleanest coworking counter in Mysore. Reliable fiber Wi-Fi, zero power cuts, and great coffee just steps away on 1st Main Road.",
          isPublished: true,
        },
        {
          authorName: "Karthik Gowda",
          authorRole: "Chartered Accountant & Advisor",
          rating: 5,
          comment:
            "Simple online booking and clear payment receipts save our firm time every month. Highly recommended for Mysuru professionals.",
          isPublished: true,
        },
      ],
    });
  }

  // 7. Site Settings
  const settings: Array<{ key: string; value: object }> = [
    { key: "hero_content", value: DEFAULT_HERO_CONTENT },
    { key: "cancellation_policy", value: DEFAULT_CANCELLATION_POLICY },
    { key: "faqs", value: DEFAULT_FAQS },
    { key: "gallery", value: DEFAULT_GALLERY },
    {
      key: "working_hours",
      value: {
        openHour: 9,
        closeHour: 21,
        days: "Monday to Sunday",
        holidays: [],
      },
    },
  ];

  for (const setting of settings) {
    await prisma.siteSetting.upsert({
      where: { key: setting.key },
      update: setting.key === "hero_content" ? { value: setting.value } : {},
      create: { key: setting.key, value: setting.value },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
