import { Request, Response } from "express";
import Attendance from "../models/Attendance";
import User from "../models/User";
import Classroom from "../models/Classroom";

interface AuthRequest extends Request {
  teacher?: {
    id: string;
    email: string;
  };
}

export const markAttendance = async (req: Request, res: Response) => {
  try {
  const { enrollmentNumber, classCode, status } = req.body;

    // Validate status
    if (!["present", "absent"].includes(status)) {
      return res.status(400).json({ message: "Invalid status value. Use 'present' or 'absent'." });
    }

    // Find student by enrollment number or email
    const student = await User.findOne({ 
      $or: [{ enrollmentNumber }, { email: enrollmentNumber }] 
    });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Check if student is verified
    if (!student.isVerified) {
      return res.status(400).json({ message: "Student email not verified" });
    }

    // Check if attendance already exists for this session
    const existingAttendance = await Attendance.findOne({ 
      userId: student._id, 
      classCode 
    });
    
    if (existingAttendance) {
      existingAttendance.status = status;
      await existingAttendance.save();
      return res.json({ 
        message: `Attendance updated to ${status} ✅`, 
        attendance: existingAttendance 
      });
    }

    // Create new attendance record
    const attendance = new Attendance({
      userId: student._id,
      classCode,
      status,
      method: "manual"
    });

    await attendance.save();

    res.json({ message: `Attendance marked as ${status} ✅`, attendance });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};

// Bulk mark attendance for multiple students
export const markBulkAttendance = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode, attendanceList } = req.body;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ classCode, teacherId });
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    const results = [];
    const errors = [];

    for (const item of attendanceList) {
      try {
  const { enrollmentNumber, status } = item;

        // Validate status
        if (!["present", "absent"].includes(status)) {
          errors.push({ enrollmentNumber, error: "Invalid status value" });
          continue;
        }

        // Find student
        const student = await User.findOne({ 
          $or: [{ enrollmentNumber }, { email: enrollmentNumber }] 
        });
        
        if (!student) {
          errors.push({ enrollmentNumber, error: "Student not found" });
          continue;
        }

        if (!student.isVerified) {
          errors.push({ enrollmentNumber, error: "Student email not verified" });
          continue;
        }

        // Check if attendance already exists
        const existingAttendance = await Attendance.findOne({ 
          userId: student._id, 
          classCode 
        });
        
        if (existingAttendance) {
          existingAttendance.status = status;
          await existingAttendance.save();
          results.push({
            enrollmentNumber,
            studentName: student.name || student.email,
            status,
            action: "updated"
          });
        } else {
          // Create new attendance
          const attendance = new Attendance({
            userId: student._id,
            classCode,
            status,
            method: "manual"
          });
          await attendance.save();
          results.push({
            enrollmentNumber,
            studentName: student.name || student.email,
            status,
            action: "created"
          });
        }
      } catch (error) {
        errors.push({ 
          enrollmentNumber: item.enrollmentNumber, 
          error: error instanceof Error ? error.message : "Unknown error" 
        });
      }
    }

    res.json({
      message: "Bulk attendance marking completed",
      classCode,
      totalProcessed: attendanceList.length,
      successful: results.length,
      failed: errors.length,
      results,
      errors
    });
  } catch (error: any) {
    console.error("Error in bulk attendance marking:", error);
    res.status(500).json({ 
      message: "Error marking bulk attendance", 
      error: error.message 
    });
  }
};

// Get all attendance records for a specific classroom
export const getClassAttendance = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode } = req.params;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify that the classroom belongs to the authenticated teacher
    const classroom = await Classroom.findOne({ classCode, teacherId });
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    // Get all attendance records for this classroom with student details
    const attendanceRecords = await Attendance.find({ classCode })
      .populate('userId', 'name email phone enrollmentNumber')
      .sort({ timestamp: -1 });

    // Format the response
    const formattedRecords = attendanceRecords.map(record => ({
      id: record._id,
      student: {
        id: record.userId._id,
        name: (record.userId as any).name,
        email: (record.userId as any).email,
        phone: (record.userId as any).phone,
        enrollmentNumber: (record.userId as any).enrollmentNumber
      },
      status: record.status,
      method: record.method,
      timestamp: record.timestamp,
      classCode: record.classCode
    }));

    res.status(200).json({
      message: "Classroom attendance retrieved successfully",
      classroom: {
        classCode: classroom.classCode,
        className: classroom.className,
        studentCount: classroom.students.length
      },
      count: formattedRecords.length,
      attendance: formattedRecords
    });
  } catch (error: any) {
    console.error("Error fetching classroom attendance:", error);
    res.status(500).json({ 
      message: "Error fetching classroom attendance", 
      error: error.message 
    });
  }
};

// Get full attendance history for a specific student
export const getStudentAttendance = async (req: AuthRequest, res: Response) => {
  try {
    const { enrollmentNumber } = req.body;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment number is required" });
    }

    // Resolve student by enrollmentNumber, email, or id
    const student = await User.findOne({
      $or: [
        { enrollmentNumber },
        { email: enrollmentNumber },
        { _id: enrollmentNumber }
      ]
    });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Use student's internal ObjectId for attendance queries
    const studentId = student._id;

    // Get all attendance records for this student
    const attendanceRecords = await Attendance.find({ userId: studentId })
      .populate({
        path: 'classCode',
        match: { teacherId },
        select: 'classCode className'
      })
      .sort({ timestamp: -1 });

    // Filter out records where classroom is null (deleted classrooms)
    const validRecords = attendanceRecords.filter(record => record.classCode);

    // Calculate attendance statistics
    const totalClasses = validRecords.length;
    const presentCount = validRecords.filter(record => record.status === 'present').length;
    const absentCount = validRecords.filter(record => record.status === 'absent').length;
    const attendancePercentage = totalClasses > 0 ? (presentCount / totalClasses * 100).toFixed(2) : 0;

    // Format the response
    const formattedRecords = validRecords.map(record => ({
      id: record._id,
      classroom: {
        classCode: record.classCode,
        className: (record.classCode as any).className
      },
      status: record.status,
      method: record.method,
      timestamp: record.timestamp
    }));

    res.status(200).json({
      message: "Student attendance retrieved successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        enrollmentNumber: student.enrollmentNumber,
        isVerified: student.isVerified
      },
      statistics: {
        totalClasses,
        presentCount,
        absentCount,
        attendancePercentage: `${attendancePercentage}%`
      },
      attendance: formattedRecords
    });
  } catch (error: any) {
    console.error("Error fetching student attendance:", error);
    res.status(500).json({ 
      message: "Error fetching student attendance", 
      error: error.message 
    });
  }
};

// Get attendance statistics for a classroom
export const getClassStatistics = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode } = req.params;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify that the classroom belongs to the authenticated teacher
    const classroom = await Classroom.findOne({ classCode, teacherId });
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    // Get attendance statistics for this classroom
    const totalAttendance = await Attendance.countDocuments({ classCode });
    const presentCount = await Attendance.countDocuments({ classCode, status: 'present' });
    const absentCount = await Attendance.countDocuments({ classCode, status: 'absent' });

    res.status(200).json({
      message: "Classroom statistics retrieved successfully",
      classroom: {
        classCode: classroom.classCode,
        className: classroom.className,
        studentCount: classroom.students.length
      },
      statistics: {
        totalAttendance,
        presentCount,
        absentCount,
        attendanceRate: totalAttendance > 0 ? (presentCount / totalAttendance * 100).toFixed(2) : 0
      }
    });
  } catch (error: any) {
    console.error("Error fetching classroom statistics:", error);
    res.status(500).json({ 
      message: "Error fetching classroom statistics", 
      error: error.message 
    });
  }
};
