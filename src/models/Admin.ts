import mongoose, { Schema, Document } from "mongoose";


export interface ITeacher extends Document {
  name: string;
  email: string;
  password: string; // we'll hash later
  id: string;
  avatar: string;
  phone: string;
  comparePassword(candidatePassword: string): Promise<boolean>;
}



const teacherSchema = new Schema<ITeacher>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
    id: {type: String, required:true, unique: true},
    avatar: {type: String, required:false},
    phone: {type: String, required:true, unique: true},
  },
  { timestamps: true }
);

export default mongoose.model<ITeacher>("Teacher", teacherSchema);
