import { Request, Response } from "express";
import Attendance from "../models/Attendance";
import User from "../models/User";
import Classroom from "../models/Classroom";
import Teacher from "../models/Admin";

interface AuthRequest extends Request {
  teacher?: {
    id: string;
    email: string;
  };
}

// Start Bluetooth scanning for a classroom
export const startBluetoothScan = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode, scanDuration = 30 } = req.body;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ 
      classCode, 
      teacherId
    });
    
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    res.status(200).json({
      message: "Bluetooth scan initiated",
      classCode,
      scanDuration: scanDuration, // seconds
      instructions: {
        step1: "Enable Bluetooth on teacher's device",
        step2: "Start scanning for nearby devices advertising enrollment numbers",
        step3: "Students should have their Bluetooth enabled and advertising their enrollment number",
        step4: "Scan will automatically detect student enrollment numbers",
        step5: "Send detected enrollment numbers to /api/attendance/bluetooth-scan"
      }
    });
  } catch (error: any) {
    console.error("Error starting Bluetooth scan:", error);
    res.status(500).json({ 
      message: "Error starting Bluetooth scan", 
      error: error.message 
    });
  }
};

// Process Bluetooth scan results and mark attendance
export const processBluetoothScan = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode, detectedEnrollmentNumbers } = req.body;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    if (!Array.isArray(detectedEnrollmentNumbers) || detectedEnrollmentNumbers.length === 0) {
      return res.status(400).json({ message: "No enrollment numbers detected" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ 
      classCode, 
      teacherId
    });
    
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    const attendanceRecords = [];
    const errors = [];

    // Process each detected enrollment number
    for (const enrollmentNumber of detectedEnrollmentNumbers) {
      try {
        // Find student by enrollment number
        const student = await User.findOne({ 
          enrollmentNumber, 
          role: 'student' 
        });

        if (!student) {
          errors.push(`Student with enrollment number ${enrollmentNumber} not found`);
          continue;
        }

        // Check if student is enrolled in this classroom
        const isEnrolled = classroom.students.some((studentId: any) => 
          studentId.toString() === (student._id as any).toString()
        );

        if (!isEnrolled) {
          errors.push(`Student ${student.name} (${enrollmentNumber}) is not enrolled in this classroom`);
          continue;
        }

        // Check if attendance already marked for today
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const existingAttendance = await Attendance.findOne({
          studentId: student._id,
          classCode,
          date: { $gte: today, $lt: tomorrow }
        });

        if (existingAttendance) {
          errors.push(`Attendance already marked for ${student.name} (${enrollmentNumber}) today`);
          continue;
        }

        // Mark attendance
        const attendance = new Attendance({
          studentId: student._id,
          classCode,
          date: new Date(),
          status: 'present',
          markedBy: 'bluetooth',
          teacherId
        });

        await attendance.save();
        attendanceRecords.push({
          studentName: student.name,
          enrollmentNumber,
          status: 'present',
          markedBy: 'bluetooth'
        });

      } catch (error: any) {
        errors.push(`Error processing ${enrollmentNumber}: ${error.message}`);
      }
    }

    res.status(200).json({
      message: "Bluetooth attendance processed",
      classCode,
      totalDetected: detectedEnrollmentNumbers.length,
      successfulMarks: attendanceRecords.length,
      errors: errors.length > 0 ? errors : undefined,
      attendanceRecords
    });

  } catch (error: any) {
    console.error("Error processing Bluetooth scan:", error);
    res.status(500).json({ 
      message: "Error processing Bluetooth scan", 
      error: error.message 
    });
  }
};

// Get students who should be in class but weren't detected via Bluetooth
export const getAbsentStudents = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode } = req.params;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ 
      classCode, 
      teacherId
    });
    
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    // Get today's attendance for this classroom
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const classroomAttendance = await Attendance.find({ 
      classCode,
      date: { $gte: today, $lt: tomorrow }
    }).populate('studentId', 'name email enrollmentNumber');

    // Get all enrolled students
    const allStudents = await User.find({ 
      _id: { $in: classroom.students },
      role: 'student'
    });

    // Find students who don't have attendance records for today
    const presentStudentIds = classroomAttendance.map(att => ((att as any).studentId._id as any).toString());
    const absentStudents = allStudents.filter(student => 
      !presentStudentIds.includes((student._id as any).toString())
    );

    // Format response
    const formattedAbsentStudents = absentStudents.map(student => ({
      studentId: (student._id as any).toString(),
      studentName: student.name || student.email,
      email: student.email,
      enrollmentNumber: student.enrollmentNumber,
      phone: student.phone
    }));

    res.status(200).json({
      message: "Absent students retrieved successfully",
      classCode,
      classroomName: (classroom as any).name,
      totalStudents: allStudents.length,
      presentCount: classroomAttendance.length,
      absentCount: absentStudents.length,
      absentStudents: formattedAbsentStudents
    });

  } catch (error: any) {
    console.error("Error getting absent students:", error);
    res.status(500).json({ 
      message: "Error getting absent students", 
      error: error.message 
    });
  }
};

// Manual attendance marking for absent students (fallback)
export const markAbsentStudentsManually = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode, absentStudentIds, status = "absent" } = req.body;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ 
      classCode, 
      teacherId
    });
    
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    if (!Array.isArray(absentStudentIds)) {
      return res.status(400).json({ message: "absentStudentIds must be an array" });
    }

    const results = [];

    for (const studentId of absentStudentIds) {
      try {
        // Check if attendance already exists for today
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const existingAttendance = await Attendance.findOne({
          studentId,
          classCode,
          date: { $gte: today, $lt: tomorrow }
        });

        if (existingAttendance) {
          // Update existing attendance
          existingAttendance.status = status;
          existingAttendance.method = "manual";
          await existingAttendance.save();
          
          results.push({
            studentId,
            status,
            action: "updated",
            method: "manual"
          });
        } else {
          // Create new attendance record
          const attendance = new Attendance({
            userId: studentId,
            classCode,
            date: new Date(),
            status,
            method: "manual"
          });
          await attendance.save();
          
          results.push({
            studentId,
            status,
            action: "created",
            method: "manual"
          });
        }
      } catch (error) {
        results.push({
          studentId,
          error: error instanceof Error ? error.message : "Unknown error"
        });
      }
    }

    res.status(200).json({
      message: "Manual attendance marking completed",
      classCode,
      totalProcessed: absentStudentIds.length,
      results
    });

  } catch (error: any) {
    console.error("Error marking absent students manually:", error);
    res.status(500).json({ 
      message: "Error marking absent students manually", 
      error: error.message 
    });
  }
};

// Get Bluetooth attendance summary for a classroom
export const getBluetoothAttendanceSummary = async (req: AuthRequest, res: Response) => {
  try {
    const { classCode } = req.params;
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Verify classroom belongs to teacher
    const classroom = await Classroom.findOne({ 
      classCode, 
      teacherId
    });
    
    if (!classroom) {
      return res.status(404).json({ message: "Classroom not found or access denied" });
    }

    // Get today's attendance records for this classroom
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const attendanceRecords = await Attendance.find({ 
      classCode,
      date: { $gte: today, $lt: tomorrow }
    }).populate('userId', 'name email enrollmentNumber');

    // Separate by method
    const bluetoothAttendance = attendanceRecords.filter(att => att.method === "bluetooth");
    const manualAttendance = attendanceRecords.filter(att => att.method === "manual");

    // Calculate statistics
    const totalAttendance = attendanceRecords.length;
    const presentCount = attendanceRecords.filter(att => att.status === "present").length;
    const absentCount = attendanceRecords.filter(att => att.status === "absent").length;
    const bluetoothPresentCount = bluetoothAttendance.filter(att => att.status === "present").length;
    const manualPresentCount = manualAttendance.filter(att => att.status === "present").length;

    res.status(200).json({
      message: "Bluetooth attendance summary retrieved",
      classroom: {
        classCode: classroom.classCode,
        className: (classroom as any).className,
        date: today.toISOString().split('T')[0]
      },
      summary: {
        totalAttendance,
        presentCount,
        absentCount,
        attendanceRate: totalAttendance > 0 ? (presentCount / totalAttendance * 100).toFixed(2) : 0,
        bluetoothMarked: bluetoothAttendance.length,
        bluetoothPresentCount,
        manualMarked: manualAttendance.length,
        manualPresentCount
      },
      bluetoothAttendance: bluetoothAttendance.map(att => ({
        studentId: att.userId._id,
        studentName: (att.userId as any).name || (att.userId as any).email,
        enrollmentNumber: att.enrollmentNumber,
        signalStrength: att.signalStrength,
        scanTimestamp: att.scanTimestamp,
        status: att.status
      })),
      manualAttendance: manualAttendance.map(att => ({
        studentId: att.userId._id,
        studentName: (att.userId as any).name || (att.userId as any).email,
        status: att.status,
        timestamp: att.timestamp
      }))
    });

  } catch (error: any) {
    console.error("Error getting Bluetooth attendance summary:", error);
    res.status(500).json({ 
      message: "Error getting Bluetooth attendance summary", 
      error: error.message 
    });
  }
};