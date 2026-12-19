import {sqliteTable,text,integer} from "drizzle-orm/sqlite-core";
export const workspaces=sqliteTable("workspaces",{userId:text("user_id").primaryKey(),data:text("data").notNull(),updated:integer("updated").notNull()});
export const credentials=sqliteTable("credentials",{userId:text("user_id").primaryKey(),encrypted:text("encrypted").notNull(),model:text("model").notNull()});
