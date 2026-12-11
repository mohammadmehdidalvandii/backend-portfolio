import { userServices } from "../services/User.services";
import { AppError } from "../utils/AppError";
import { Request , Response } from "express";

export const userController = {
    async register(req:Request , res:Response){
        const {username , email , password} = req.body;
        if(!username || !email || !password){
            throw new AppError(400, 'All Fields are required');
        };

        const result = await userServices.create({username , email , password} , req.user?._id);
        res.status(201).json({
            status:'Successful',
            message:'Created User successfully ✅',
            data:result
        })
    },
    async login(req:Request , res:Response){
        const {email , password} = req.body;
        if(!email || !password){
            throw new AppError(400, 'All fields are required');
        }
        const {token} = await userServices.login({email , password});

        res.cookie('token' , token,{
            httpOnly:true,
            sameSite:'none',
            secure:true,
            path:'/',
            maxAge: 60 * 60 * 1000
        });

        res.status(200).json({
            status:'Successful',
            message:'Login Successfully ✅',
            data:token
        })
    }
}
