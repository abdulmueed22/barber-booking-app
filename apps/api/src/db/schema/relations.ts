import { relations } from 'drizzle-orm';
import { adminLogs } from './admin';
import { bookingServices, bookings } from './bookings';
import { categories, services, staff, staffServices } from './catalog';
import { chatMessages, kbDocuments } from './chat';
import { favourites, notifications } from './engagement';
import { reviewReports, reviews } from './reviews';
import { shopHours, shopPhotos, shops, timeOff } from './shops';
import { passwordResetTokens, refreshTokens, users } from './users';

// Relations for Drizzle's relational query API (`db.query.*`). They add no database constraints.

export const usersRelations = relations(users, ({ one, many }) => ({
  shop: one(shops, { fields: [users.id], references: [shops.ownerId] }),
  refreshTokens: many(refreshTokens),
  passwordResetTokens: many(passwordResetTokens),
  bookings: many(bookings),
  reviews: many(reviews),
  favourites: many(favourites),
  notifications: many(notifications),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, { fields: [passwordResetTokens.userId], references: [users.id] }),
}));

export const shopsRelations = relations(shops, ({ one, many }) => ({
  owner: one(users, { fields: [shops.ownerId], references: [users.id] }),
  photos: many(shopPhotos),
  hours: many(shopHours),
  timeOff: many(timeOff),
  services: many(services),
  staff: many(staff),
  bookings: many(bookings),
  reviews: many(reviews),
}));

export const shopPhotosRelations = relations(shopPhotos, ({ one }) => ({
  shop: one(shops, { fields: [shopPhotos.shopId], references: [shops.id] }),
}));

export const shopHoursRelations = relations(shopHours, ({ one }) => ({
  shop: one(shops, { fields: [shopHours.shopId], references: [shops.id] }),
}));

export const timeOffRelations = relations(timeOff, ({ one }) => ({
  shop: one(shops, { fields: [timeOff.shopId], references: [shops.id] }),
  staff: one(staff, { fields: [timeOff.staffId], references: [staff.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  services: many(services),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  shop: one(shops, { fields: [services.shopId], references: [shops.id] }),
  category: one(categories, { fields: [services.categoryId], references: [categories.id] }),
  staffServices: many(staffServices),
}));

export const staffRelations = relations(staff, ({ one, many }) => ({
  shop: one(shops, { fields: [staff.shopId], references: [shops.id] }),
  user: one(users, { fields: [staff.userId], references: [users.id] }),
  staffServices: many(staffServices),
  bookings: many(bookings),
}));

export const staffServicesRelations = relations(staffServices, ({ one }) => ({
  staff: one(staff, { fields: [staffServices.staffId], references: [staff.id] }),
  service: one(services, { fields: [staffServices.serviceId], references: [services.id] }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  customer: one(users, { fields: [bookings.customerId], references: [users.id] }),
  shop: one(shops, { fields: [bookings.shopId], references: [shops.id] }),
  staff: one(staff, { fields: [bookings.staffId], references: [staff.id] }),
  services: many(bookingServices),
  review: one(reviews, { fields: [bookings.id], references: [reviews.bookingId] }),
}));

export const bookingServicesRelations = relations(bookingServices, ({ one }) => ({
  booking: one(bookings, { fields: [bookingServices.bookingId], references: [bookings.id] }),
  service: one(services, { fields: [bookingServices.serviceId], references: [services.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one, many }) => ({
  booking: one(bookings, { fields: [reviews.bookingId], references: [bookings.id] }),
  customer: one(users, { fields: [reviews.customerId], references: [users.id] }),
  shop: one(shops, { fields: [reviews.shopId], references: [shops.id] }),
  reports: many(reviewReports),
}));

export const reviewReportsRelations = relations(reviewReports, ({ one }) => ({
  review: one(reviews, { fields: [reviewReports.reviewId], references: [reviews.id] }),
  user: one(users, { fields: [reviewReports.userId], references: [users.id] }),
}));

export const favouritesRelations = relations(favourites, ({ one }) => ({
  customer: one(users, { fields: [favourites.customerId], references: [users.id] }),
  shop: one(shops, { fields: [favourites.shopId], references: [shops.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));

export const kbDocumentsRelations = relations(kbDocuments, ({ one }) => ({
  uploader: one(users, { fields: [kbDocuments.uploadedBy], references: [users.id] }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  user: one(users, { fields: [chatMessages.userId], references: [users.id] }),
}));

export const adminLogsRelations = relations(adminLogs, ({ one }) => ({
  admin: one(users, { fields: [adminLogs.adminId], references: [users.id] }),
}));
