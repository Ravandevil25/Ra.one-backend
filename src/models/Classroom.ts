import mongoose, { Schema, Document } from "mongoose";

export interface IClassroom extends Document {
  teacherId: mongoose.Types.ObjectId;
  className: string;
  classCode?: string;
  students: mongoose.Types.ObjectId[]; // array of User ids
  createdAt: Date;
}

const ClassroomSchema: Schema<IClassroom> = new Schema(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: "Teacher", required: true },
    className: { type: String, required: true },
    classCode: { type: String, unique: true },
    students: [{ type: Schema.Types.ObjectId, ref: "User" }]
  },
  { timestamps: true }
);

// Optional: generate a classCode when creating
ClassroomSchema.pre("save", function (next) {
  if (this.isNew && !this.classCode) {
    const ts = Date.now().toString().slice(-6);
    const rand = Math.floor(Math.random() * 900 + 100).toString();
    this.classCode = `CLS${ts}${rand}`;
  }
  next();
});

export default mongoose.model<IClassroom>("Classroom", ClassroomSchema);
