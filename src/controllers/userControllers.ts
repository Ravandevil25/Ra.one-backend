import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import Student from "../models/User"; // assuming User model is for students
import nodemailer from "nodemailer";
import Attendance from "../models/Attendance";

import { Request as ExRequest } from "express";

// Login student with one-time code
export const loginStudent = async (req: Request, res: Response) => {
  try {
    const { oneTimeCode, enrollmentNumber } = req.body;

    if (!oneTimeCode || !enrollmentNumber) {
      return res.status(400).json({
        message: "One-time code and enrollment number are required",
      });
    }

    // Find student by enrollment number and one-time code
    const student = await Student.findOne({
      enrollmentNumber,
      oneTimeCode,
    });

    if (!student) {
      return res.status(400).json({
        message:
          "Invalid one-time code, enrollment number, or code has expired",
      });
    }

    // Mark student as verified and clear one-time code
    student.isVerified = true;
    student.oneTimeCode = undefined;
    student.oneTimeCodeExpiry = undefined;
    await student.save();

    // Create JWT token
    const token = jwt.sign(
      {
        id: student._id,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber,
      },
      process.env.JWT_SECRET as string,
      { expiresIn: "30d" }
    );

    res.status(200).json({
      message: "Login successful",
      token,
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber,
        phone: student.phone,
        isVerified: student.isVerified,
      },
    });
  } catch (error: any) {
    console.error("Error logging in student:", error);
    res.status(500).json({
      message: "Error logging in student",
      error: error.message,
    });
  }
};

// Get student enrollment number for Bluetooth advertising
export const getStudentEnrollmentNumber = async (
  req: Request,
  res: Response
) => {
  try {
    const { enrollmentNumber } = req.params;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment Number is required" });
    }

    const student = await Student.findById(enrollmentNumber);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    if (!student.isVerified) {
      return res
        .status(400)
        .json({ message: "Student account is not verified" });
    }

    res.status(200).json({
      message: "Enrollment number retrieved successfully",
      enrollmentNumber: student.enrollmentNumber,
    });
  } catch (error: any) {
    console.error("Error getting student enrollment number:", error);
    res.status(500).json({
      message: "Error retrieving enrollment number",
      error: error.message,
    });
  }
};

// Resend one-time code (for teachers to regenerate)
export const resendOneTimeCode = async (req: Request, res: Response) => {
  try {
    const { enrollmentNumber } = req.body;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment number is required" });
    }

    const student = await Student.findById(enrollmentNumber);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Check if student is already verified
    if (student.isVerified) {
      return res.status(400).json({ message: "Student is already verified" });
    }

    // Generate new one-time code
    const oneTimeCode = Math.floor(100000 + Math.random() * 900000).toString();

    // Update student with new one-time code and expiry
    student.oneTimeCode = oneTimeCode;
    student.oneTimeCodeExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await student.save();

    // Setup Gmail SMTP
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    // Send new one-time code email
    await transporter.sendMail({
      from: `"Attendance System" <${process.env.EMAIL_USER}>`,
      to: student.email,
      subject: "New Login Code - Attendance System",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #333;">New Login Code</h2>
          <p>Hello ${student.name || "Student"},</p>
          <p>Your new login code for the attendance system is:</p>
          
          <div style="background-color: #f4f4f4; padding: 20px; text-align: center; margin: 20px 0;">
            <h1 style="color: #007bff; font-size: 32px; margin: 0; letter-spacing: 5px;">${oneTimeCode}</h1>
          </div>
          
          <p><strong>Enrollment Number:</strong> ${student.enrollmentNumber}</p>
          
          <p style="color: #666; font-size: 14px;">
            This code will expire in 24 hours.
          </p>
          
          <p>Best regards,<br>Attendance System Team</p>
        </div>
      `,
    });

    res.status(200).json({
      message: "New one-time code sent successfully to student email",
      studentId: student._id,
      email: student.email,
    });
  } catch (error: any) {
    console.error("Error resending one-time code:", error);
    res.status(500).json({
      message: "Error resending one-time code",
      error: error.message,
    });
  }
};

// Get student profile
export const getStudentProfile = async (req: Request, res: Response) => {
  try {
    const { enrollmentNumber } = req.params;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment number is required" });
    }

    const student = await Student.findOne({ enrollmentNumber });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Use the student's internal _id for attendance queries
    const studentObjectId = student._id;

    // Get student attendance statistics
    const totalAttendanceRecords = await Attendance.countDocuments({
      userId: studentObjectId,
    });
    const presentRecords = await Attendance.countDocuments({
      userId: studentObjectId,
      status: "present",
    });
    const absentRecords = await Attendance.countDocuments({
      userId: studentObjectId,
      status: "absent",
    });

    // Get recent attendance records
    const recentAttendance = await Attendance.find({ userId: studentObjectId })
      .populate({
        path: "classCode",
        select: "classCode className"
      })
      .sort({ timestamp: -1 })
      .limit(5);

    // Filter out records where classroom is null (deleted classrooms)
    const validRecentAttendance = recentAttendance.filter(
      (record) => record.classCode
    );

    // Get attendance by method
    const bluetoothAttendance = await Attendance.countDocuments({
      userId: studentObjectId,
      method: "bluetooth",
    });
    const manualAttendance = await Attendance.countDocuments({
      userId: studentObjectId,
      method: "manual",
    });

    res.status(200).json({
      message: "Student profile retrieved successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        enrollmentNumber: student.enrollmentNumber,
        isVerified: student.isVerified,
        createdAt: (student as any).createdAt,
        updatedAt: (student as any).updatedAt,
      },
      statistics: {
        totalAttendanceRecords,
        presentRecords,
        absentRecords,
        attendancePercentage:
          totalAttendanceRecords > 0
            ? ((presentRecords / totalAttendanceRecords) * 100).toFixed(2)
            : 0,
        bluetoothAttendance,
        manualAttendance,
      },
      recentAttendance: validRecentAttendance.map((record) => ({
        id: record._id,
        classroom: {
          classCode: record.classCode,
          className: (record.classCode as any).className
        },
        status: record.status,
        method: record.method,
        timestamp: record.timestamp,
      })),
    });
  } catch (error: any) {
    console.error("Error getting student profile:", error);
    res.status(500).json({
      message: "Error retrieving student profile",
      error: error.message,
    });
  }
};

// Update student profile
export const updateStudentProfile = async (req: Request, res: Response) => {
  try {
    const { enrollmentNumber } = req.params;
    const { name, phone } = req.body;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment Number is required" });
    }

    const student = await Student.findById(enrollmentNumber);
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Update allowed fields
    if (name !== undefined) student.name = name;
    if (phone !== undefined) student.phone = phone;

    await student.save();

    res.status(200).json({
      message: "Student profile updated successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        enrollmentNumber: student.enrollmentNumber,
        isVerified: student.isVerified,
        updatedAt: (student as any).updatedAt,
      },
    });
  } catch (error: any) {
    console.error("Error updating student profile:", error);
    res.status(500).json({
      message: "Error updating student profile",
      error: error.message,
    });
  }
};

// Get student dashboard data
export const getStudentDashboard = async (req: Request, res: Response) => {
  try {
    const { enrollmentNumber } = req.params;

    if (!enrollmentNumber) {
      return res.status(400).json({ message: "Enrollment Number is required" });
    }

    // Resolve student (accept enrollmentNumber, email, or _id)
    const student = await Student.findOne({
      $or: [
        { enrollmentNumber }
      ],
    });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Get overall attendance statistics
    const totalAttendanceRecords = await Attendance.countDocuments({
      userId: enrollmentNumber,
    });
    const presentRecords = await Attendance.countDocuments({
      userId: enrollmentNumber,
      status: "present",
    });
    const absentRecords = await Attendance.countDocuments({
      userId: enrollmentNumber,
      status: "absent",
    });

    // Get this month's attendance
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const thisMonthAttendance = await Attendance.countDocuments({
      userId: enrollmentNumber,
      timestamp: { $gte: startOfMonth },
    });

    const thisMonthPresent = await Attendance.countDocuments({
      userId: enrollmentNumber,
      status: "present",
      timestamp: { $gte: startOfMonth },
    });

    // Get attendance by method
    const bluetoothAttendance = await Attendance.countDocuments({
      userId: enrollmentNumber,
      method: "bluetooth",
    });
    const manualAttendance = await Attendance.countDocuments({
      userId: enrollmentNumber,
      method: "manual",
    });

    // Get recent classrooms attended
    const recentSessions = await Attendance.find({
      userId: enrollmentNumber,
      status: "present",
    })
      .populate({
        path: "classCode",
        select: "classCode className"
      })
      .sort({ timestamp: -1 })
      .limit(5);

    const validRecentSessions = recentSessions.filter(
      (record) => record.classCode
    );

    // Get attendance trend (last 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const weeklyAttendance = await Attendance.find({
      userId: enrollmentNumber,
      timestamp: { $gte: sevenDaysAgo },
    }).sort({ timestamp: 1 });

    res.status(200).json({
      message: "Student dashboard data retrieved successfully",
      student: {
        id: student.enrollmentNumber,
        name: student.name,
        email: student.email,
        phone: student.phone,
        enrollmentNumber: student.enrollmentNumber,
        isVerified: student.isVerified,
      },
      dashboard: {
        overall: {
          totalAttendanceRecords,
          presentRecords,
          absentRecords,
          attendancePercentage:
            totalAttendanceRecords > 0
              ? ((presentRecords / totalAttendanceRecords) * 100).toFixed(2)
              : 0,
        },
        thisMonth: {
          totalAttendance: thisMonthAttendance,
          presentRecords: thisMonthPresent,
          attendancePercentage:
            thisMonthAttendance > 0
              ? ((thisMonthPresent / thisMonthAttendance) * 100).toFixed(2)
              : 0,
        },
        byMethod: {
          bluetoothAttendance,
          manualAttendance,
        },
        recentSessions: validRecentSessions.map((record) => ({
          classCode: record.classCode,
          className: (record.classCode as any).className,
          attendanceDate: record.timestamp,
          method: record.method,
        })),
        weeklyTrend: weeklyAttendance.map((record) => ({
          date: record.timestamp,
          status: record.status,
          method: record.method,
        })),
      },
    });
  } catch (error: any) {
    console.error("Error getting student dashboard:", error);
    res.status(500).json({
      message: "Error retrieving dashboard data",
      error: error.message,
    });
  }
};

// Get profile for authenticated student (uses studentProtect middleware)
export const getMyProfile = async (req: ExRequest, res: Response) => {
  try {
    const studentId = (req as any).student?.id;
    if (!studentId)
      return res.status(401).json({ message: "Not authenticated" });

    const student = await Student.findById(studentId);
    if (!student) return res.status(404).json({ message: "Student not found" });

    // Get student attendance statistics
    const totalAttendanceRecords = await Attendance.countDocuments({
      userId: student._id,
    });
    const presentRecords = await Attendance.countDocuments({
      userId: student._id,
      status: "present",
    });
    const absentRecords = await Attendance.countDocuments({
      userId: student._id,
      status: "absent",
    });

    // recent attendance
    const recentAttendance = await Attendance.find({ userId: student._id })
      .populate({
        path: "classCode",
        select: "classCode className"
      })
      .sort({ timestamp: -1 })
      .limit(5);

    const validRecentAttendance = recentAttendance.filter(
      (record) => record.classCode
    );

    res.status(200).json({
      message: "Profile retrieved",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        phone: student.phone,
        enrollmentNumber: student.enrollmentNumber,
        isVerified: student.isVerified,
      },
      statistics: {
        totalAttendanceRecords,
        presentRecords,
        absentRecords,
        attendancePercentage:
          totalAttendanceRecords > 0
            ? ((presentRecords / totalAttendanceRecords) * 100).toFixed(2)
            : 0,
      },
      recentAttendance: validRecentAttendance.map((record) => ({
        id: record._id,
        classroom: {
          classCode: record.classCode,
          className: (record.classCode as any).className
        },
        status: record.status,
        method: record.method,
        timestamp: record.timestamp,
      })),
    });
  } catch (error: any) {
    console.error("Error getting my profile:", error);
    res
      .status(500)
      .json({ message: "Error retrieving profile", error: error.message });
  }
};

// Get all students (for admin/teacher use)
export const getAllStudents = async (req: Request, res: Response) => {
  try {
    const { page = 1, limit = 10, search = "", verified = "all" } = req.query;

    const skip = (Number(page) - 1) * Number(limit);

    // Build query
    const query: any = {};

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { enrollmentNumber: { $regex: search, $options: "i" } },
      ];
    }

    if (verified === "true") {
      query.isVerified = true;
    } else if (verified === "false") {
      query.isVerified = false;
    }

    const students = await Student.find(query)
      .select("-oneTimeCode -oneTimeCodeExpiry")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const totalStudents = await Student.countDocuments(query);

    // Get attendance statistics for each student
    const studentsWithStats = await Promise.all(
      students.map(async (student) => {
        const totalAttendance = await Attendance.countDocuments({
          userId: student._id,
        });
        const presentAttendance = await Attendance.countDocuments({
          userId: student._id,
          status: "present",
        });

        return {
          id: student._id,
          name: student.name,
          email: student.email,
          phone: student.phone,
          enrollmentNumber: student.enrollmentNumber,
          isVerified: student.isVerified,
          createdAt: (student as any).createdAt,
          statistics: {
            totalAttendance,
            presentAttendance,
            attendancePercentage:
              totalAttendance > 0
                ? ((presentAttendance / totalAttendance) * 100).toFixed(2)
                : 0,
          },
        };
      })
    );

    res.status(200).json({
      message: "Students retrieved successfully",
      students: studentsWithStats,
      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(totalStudents / Number(limit)),
        totalStudents,
        hasNext: skip + Number(limit) < totalStudents,
        hasPrev: Number(page) > 1,
      },
    });
  } catch (error: any) {
    console.error("Error getting students:", error);
    res.status(500).json({
      message: "Error retrieving students",
      error: error.message,
    });
  }
};
