import mongoose, { Schema, Document } from "mongoose";

export interface IAttendance extends Document {
  userId: mongoose.Types.ObjectId;
  classCode: string;
  status: "present" | "absent";
  timestamp: Date;
  method: "bluetooth" | "manual"; // How attendance was marked
  enrollmentNumber?: string; // Student's enrollment number (if marked via Bluetooth)
  signalStrength?: number; // Bluetooth signal strength (RSSI)
  scanTimestamp?: Date; // When the Bluetooth scan was performed
}

const AttendanceSchema: Schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    classCode: { type: String, required: true },
    status: { type: String, enum: ["present", "absent"], default: "present" },
    timestamp: { type: Date, default: Date.now },
    method: { type: String, enum: ["bluetooth", "manual"], default: "manual" },
    enrollmentNumber: { type: String },
    signalStrength: { type: Number },
    scanTimestamp: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.model<IAttendance>("Attendance", AttendanceSchema);
