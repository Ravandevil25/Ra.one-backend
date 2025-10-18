import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import Teacher from "../models/Admin";
import Attendance from "../models/Attendance";
import Classroom from "../models/Classroom";
import User from "../models/User";

interface AuthRequest extends Request {
  teacher?: {
    id: string;
    email: string;
  };
}


//Register Teacher
export const registerTeacher = async (req: Request, res: Response) => {
  try {
    const { name, email, password, id, avatar, phone } = req.body;

    // Check if teacher already exists
    const existingTeacher = await Teacher.findOne({ email });
    if (existingTeacher) {
      return res.status(400).json({ message: "Teacher already registered" });
    }

    // ✅ Hash password before saving
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const teacher = new Teacher({
      name,
      email,
      password: hashedPassword, // ✅ store hashed password
      id,
      avatar,
      phone,
    });

    await teacher.save();

    res.status(201).json({
      message: "Teacher registered successfully",
      teacher,
    });
  } catch (error) {
    res.status(500).json({ message: "Error registering teacher", error });
  }
};

//Login Teacher
export const loginTeacher = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    // login attempt received (email only logged)

    // 1. Find teacher
    const teacher = await Teacher.findOne({ email });
    if (!teacher) {
      return res.status(400).json({ message: "Invalid email or password" });
    }


    // 2. Compare hashed password
    const isMatch = await bcrypt.compare(password, teacher.password);

    if (!isMatch) {
      return res.status(400).json({ message: "Invalid email or password" });
    }

    // 3. Create JWT token
    const token = jwt.sign(
      { id: teacher._id, email: teacher.email },
      process.env.JWT_SECRET as string,
      { expiresIn: "30d" }
    );


    res.status(200).json({
      message: "Login successful",
      token,
    });
  } catch (error) {
    console.error("🔥 Login error:", error);
    res.status(500).json({ message: "Error logging in", error });
  }
};

// Get teacher profile
export const getTeacherProfile = async (req: AuthRequest, res: Response) => {
  try {
    // Require a token (explicit). Accept token from Authorization header or from body/query.
    let token: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    } else if ((req as any).body?.token) {
      token = (req as any).body.token;
    } else if ((req as any).query?.token) {
      token = (req as any).query.token as string;
    }

    // If middleware already set req.teacher.id, prefer that (backwards compat)
    let teacherId: string | undefined = req.teacher?.id;

    if (!teacherId) {
      if (!token) {
        return res.status(401).json({ message: "Token required" });
      }

      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as any;
        teacherId = decoded?.id;
      } catch (err) {
        return res.status(401).json({ message: "Invalid token" });
      }
    }

    const teacher = await Teacher.findById(teacherId).select('-password');
    if (!teacher) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    // Get teacher statistics
    const totalClassrooms = await Classroom.countDocuments({ teacherId });
    const totalAttendanceRecords = await Attendance.countDocuments({
      classCode: { $in: await Classroom.find({ teacherId }).distinct('classCode') }
    });

    res.status(200).json({
      message: "Teacher profile retrieved successfully",
      teacher: {
        id: teacher._id,
        name: teacher.name,
        email: teacher.email,
        teacherId: teacher.id,
        avatar: teacher.avatar,
        phone: teacher.phone,
        createdAt: (teacher as any).createdAt,
        updatedAt: (teacher as any).updatedAt
      },
      statistics: {
        totalClassrooms,
        totalAttendanceRecords
      }
    });
  } catch (error: any) {
    console.error("Error getting teacher profile:", error);
    res.status(500).json({ 
      message: "Error retrieving teacher profile", 
      error: error.message 
    });
  }
};

// Update teacher profile
export const updateTeacherProfile = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { name, phone, avatar } = req.body;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    const teacher = await Teacher.findById(teacherId);
    if (!teacher) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    // Update allowed fields
    if (name !== undefined) teacher.name = name;
    if (phone !== undefined) teacher.phone = phone;
    if (avatar !== undefined) teacher.avatar = avatar;

    await teacher.save();

    res.status(200).json({
      message: "Teacher profile updated successfully",
      teacher: {
        id: teacher._id,
        name: teacher.name,
        email: teacher.email,
        teacherId: teacher.id,
        avatar: teacher.avatar,
        phone: teacher.phone,
        updatedAt: (teacher as any).updatedAt
      }
    });
  } catch (error: any) {
    console.error("Error updating teacher profile:", error);
    res.status(500).json({ 
      message: "Error updating teacher profile", 
      error: error.message 
    });
  }
};

// Change teacher password
export const changeTeacherPassword = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { currentPassword, newPassword } = req.body;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ 
        message: "Current password and new password are required" 
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ 
        message: "New password must be at least 6 characters long" 
      });
    }

    const teacher = await Teacher.findById(teacherId);
    if (!teacher) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, teacher.password);
    if (!isCurrentPasswordValid) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedNewPassword = await bcrypt.hash(newPassword, salt);

    // Update password
    teacher.password = hashedNewPassword;
    await teacher.save();

    res.status(200).json({
      message: "Password changed successfully"
    });
  } catch (error: any) {
    console.error("Error changing teacher password:", error);
    res.status(500).json({ 
      message: "Error changing password", 
      error: error.message 
    });
  }
};

// Get teacher dashboard data
export const getTeacherDashboard = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }

    // Get teacher info
    const teacher = await Teacher.findById(teacherId).select('-password');
    if (!teacher) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    // Get recent classrooms
    const recentClassrooms = await Classroom.find({ teacherId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('classCode className subject createdAt');

    // Get total statistics
    const totalClassrooms = await Classroom.countDocuments({ teacherId });
    const totalStudents = await User.countDocuments({ isVerified: true });
    
    // Get attendance statistics for all teacher's classrooms
    const teacherClassCodes = await Classroom.find({ teacherId }).distinct('classCode');
    const totalAttendanceRecords = await Attendance.countDocuments({
      classCode: { $in: teacherClassCodes }
    });
    
    const presentRecords = await Attendance.countDocuments({
      classCode: { $in: teacherClassCodes },
      status: 'present'
    });

    // Get today's classrooms (assuming classrooms have dates, but since they don't, we'll skip this for now)
    const todayClassrooms: any[] = []; // Placeholder - classrooms don't have specific dates like sessions did

    res.status(200).json({
      message: "Teacher dashboard data retrieved successfully",
      teacher: {
        id: teacher._id,
        name: teacher.name,
        email: teacher.email,
        avatar: teacher.avatar
      },
      dashboard: {
        totalClassrooms,
        totalStudents,
        totalAttendanceRecords,
        presentRecords,
        attendanceRate: totalAttendanceRecords > 0 ? 
          ((presentRecords / totalAttendanceRecords) * 100).toFixed(2) : 0,
        recentClassrooms,
        todayClassrooms
      }
    });
  } catch (error: any) {
    console.error("Error getting teacher dashboard:", error);
    res.status(500).json({ 
      message: "Error retrieving dashboard data", 
      error: error.message 
    });
  }
};



// Get all students for teacher dashboard
export const getTeacherStudents = async (req: AuthRequest, res: Response) => {
  try {
    const teacherId = req.teacher?.id;
    const { page = 1, limit = 10, search = '', verified = 'all' } = req.query;

    if (!teacherId) {
      return res.status(401).json({ message: "Teacher not authenticated" });
    }
    
    const skip = (Number(page) - 1) * Number(limit);
    
    // Build query
    const query: any = { addedBy: teacherId };
    
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { enrollmentNumber: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (verified === 'true') {
      query.isVerified = true;
    } else if (verified === 'false') {
      query.isVerified = false;
    }

    const students = await User.find(query)
      .select('-oneTimeCode -oneTimeCodeExpiry')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const totalStudents = await User.countDocuments(query);

    // Get attendance statistics for each student
    const studentsWithStats = await Promise.all(
      students.map(async (student) => {
        const totalAttendance = await Attendance.countDocuments({ userId: student._id });
        const presentAttendance = await Attendance.countDocuments({ 
          userId: student._id, 
          status: 'present' 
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
            attendancePercentage: totalAttendance > 0 ? 
              ((presentAttendance / totalAttendance) * 100).toFixed(2) : 0
          }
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
        hasPrev: Number(page) > 1
      }
    });
  } catch (error: any) {
    console.error("Error getting teacher students:", error);
    res.status(500).json({ 
      message: "Error retrieving students", 
      error: error.message 
    });
  }
};
