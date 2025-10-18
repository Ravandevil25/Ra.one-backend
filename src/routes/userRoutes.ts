import express from "express";
import { 
  loginStudent, 
  getStudentEnrollmentNumber, 
  resendOneTimeCode,
  getStudentProfile,
  updateStudentProfile,
  getStudentDashboard,
  getAllStudents
} from "../controllers/userController";
import { studentProtect } from "../middleware/utils/authMiddleware";

const router = express.Router();

// Student login and enrollment routes
router.post("/login", loginStudent);
router.get("/enrollment/:enrollmentNumber", getStudentEnrollmentNumber);
router.post("/resend-code", resendOneTimeCode);

// Student profile routes
router.get("/me", studentProtect, (req, res, next) => {
  // delegate to controller; controller will read student from req.student
  const handler = require('../controllers/userController').getMyProfile;
  return handler(req, res, next);
});
router.get("/profile/:enrollmentNumber", getStudentProfile);
router.put("/profile/:enrollmentNumber", updateStudentProfile);
router.get("/dashboard/:enrollmentNumber", getStudentDashboard);

// Admin/Teacher routes for student management
router.get("/all", getAllStudents);

export default router;
