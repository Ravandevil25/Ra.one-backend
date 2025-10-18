// Update class details (e.g., className)
export const manageClass = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { classId } = req.params;
    const { className } = req.body;

    if (!teacherId)
      return res.status(401).json({ message: "Teacher not authenticated" });
    if (!className)
      return res.status(400).json({ message: "className is required" });

    const classroom = await Classroom.findOne({ classCode: classId });
    if (!classroom) return res.status(404).json({ message: "Class not found" });
    if (classroom.teacherId.toString() !== teacherId)
      return res.status(403).json({ message: "Access denied" });

    classroom.className = className;
    await classroom.save();

    res.status(200).json({ message: "Class updated successfully", class: classroom });
  } catch (error: any) {
    console.error("Error updating class:", error);
    res.status(500).json({ message: "Error updating class", error: error.message });
  }
};
import { Request, Response } from "express";
import Classroom from "../models/Classroom";
import User from "../models/User";

interface AuthRequest extends Request {
  teacher?: {
    id: string;
    email: string;
  };
}

// Create a new class for the authenticated teacher
export const createClass = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { className } = req.body;

    if (!teacherId)
      return res.status(401).json({ message: "Teacher not authenticated" });
    if (!className)
      return res.status(400).json({ message: "className is required" });

    const classroom = new Classroom({ teacherId, className });
    await classroom.save();

    res.status(201).json({ message: "Class created", class: classroom });
  } catch (error: any) {
    console.error("Error creating class:", error);
    res
      .status(500)
      .json({ message: "Error creating class", error: error.message });
  }
};

// Add students to a class by IDs
export const addStudentsToClass = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { classId } = req.params;
    const { students } = req.body; // array of student objects: [{ email, phone, enrollmentNumber, name }]

    if (!teacherId)
      return res.status(401).json({ message: "Teacher not authenticated" });
    if (!Array.isArray(students) || students.length === 0)
      return res.status(400).json({ message: "students array is required" });

    const classroom = await Classroom.findOne({ classCode: classId });
    if (!classroom) return res.status(404).json({ message: "Class not found" });
    if (classroom.teacherId.toString() !== teacherId)
      return res.status(403).json({ message: "Access denied" });

    const addedStudents = [];
    const existingStudents = [];

    // Process each student
    for (const studentData of students) {
      const { email, phone, enrollmentNumber, name } = studentData;

      if (!email || !phone || !enrollmentNumber || !name) {
        return res.status(400).json({
          message:
            "Each student must have email, phone, enrollmentNumber, and name",
        });
      }

      // Check if student already exists
      let student = await User.findOne({ enrollmentNumber });

      if (student) {
        // Student exists, check if already in class
        const studentIdStr = (student._id as any).toString();
        if (!classroom.students.includes(studentIdStr as any)) {
          classroom.students.push(student._id as any);
          existingStudents.push({
            id: student._id,
            name: student.name,
            email: student.email,
            enrollmentNumber: student.enrollmentNumber,
          });
        }
      } else {
        // Create new student
        student = new User({
          email,
          phone,
          enrollmentNumber,
          name,
          addedBy: teacherId,
          isVerified: false, // Will be verified when they login with one-time code
        });
        await student.save();
        classroom.students.push(student._id as any);
        addedStudents.push({
          id: student._id,
          name: student.name,
          email: student.email,
          enrollmentNumber: student.enrollmentNumber,
        });
      }
    }

    await classroom.save();

    res.status(200).json({
      message: "Students processed successfully",
      added: addedStudents.length,
      existing: existingStudents.length,
      newStudents: addedStudents,
      existingStudents: existingStudents,
    });
  } catch (error: any) {
    console.error("Error adding students to class:", error);
    res
      .status(500)
      .json({ message: "Error adding students", error: error.message });
  }
};

// Get students of a class
export const getClassStudents = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { classId } = req.params;

    if (!teacherId)
      return res.status(401).json({ message: "Teacher not authenticated" });

    const classroom = await Classroom.findOne({ classCode: classId }).populate(
      "students",
      "name email enrollmentNumber phone isVerified"
    );
    if (!classroom) return res.status(404).json({ message: "Class not found" });
    if (classroom.teacherId.toString() !== teacherId)
      return res.status(403).json({ message: "Access denied" });

    res
      .status(200)
      .json({ message: "Students retrieved", students: classroom.students });
  } catch (error: any) {
    console.error("Error getting class students:", error);
    res
      .status(500)
      .json({ message: "Error retrieving students", error: error.message });
  }
};

// Get classes of authenticated teacher
export const getMyClasses = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    if (!teacherId)
      return res.status(401).json({ message: "Teacher not authenticated" });

    const classes = await Classroom.find({ teacherId }).select(
      "className classCode students createdAt"
    );
    res.status(200).json({ message: "Classes retrieved", classes });
  } catch (error: any) {
    console.error("Error getting teacher classes:", error);
    res
      .status(500)
      .json({ message: "Error retrieving classes", error: error.message });
  }
};
