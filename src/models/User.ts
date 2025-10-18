import mongoose, { Schema, Document } from "mongoose";

export interface IUser extends Document {
  email: string;
  phone: string;
  enrollmentNumber: string;
  name?: string;
  oneTimeCode?: string;
  oneTimeCodeExpiry?: Date;
  isVerified: boolean;
  addedBy?: string; // Teacher ID who added this student
}
const UserSchema: Schema<IUser> = new Schema(
  {
    email: { type: String, required: true, unique: true },
    phone: { type: String, required: true },
    enrollmentNumber: { type: String, required: true, unique: true },
    name: { type: String },
    oneTimeCode: { type: String },
    oneTimeCodeExpiry: { type: Date },
    isVerified: { type: Boolean, default: false },
    addedBy: { type: String, ref: 'Teacher' },
  },
  { timestamps: true }
);

export default mongoose.model<IUser>("User", UserSchema);
