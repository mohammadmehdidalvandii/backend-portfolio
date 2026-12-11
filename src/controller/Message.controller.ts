import { messageServices } from "../services/Message.services";
import {Request , Response} from 'express';

export const messageController = {
    async create(req:Request , res:Response){
        const data = req.body;
        const message = await messageServices.createMessage(data);
        res.status(201).json({
            status:'Successful',
            message:'Message created successfully ✅',
            data:message
        })
    },
    async update(req:Request , res:Response){
        const id = String(req.params.id);
        const updateData = {
            ...req.body
        };
        const message = await messageServices.updateMessageById(id , updateData )
        res.status(200).json({
            status:'Successful',
            message:'Message updated successfully ✅',
            data:message
        })
    },
    async delete(req:Request , res:Response){
        const id = String(req.params.id);
        await messageServices.deleteMessageById(id);
        res.status(200).json({
            status:'Successful',
            message:'Delete message successfully ✅'
        })
    },
    async getById(req:Request , res:Response){
        const id = String(req.params.id);
        const message = await messageServices.getMessageById(id)
        res.status(200).json({
            status:'Successful',
            message:'Get message by id successfully ✅',
            data:message
        })
    },
    async getAll(_req:Request , res:Response){
        const messages = await messageServices.getMessageAll();
        res.status(200).json({
            status:'Successful',
            message:'Get all messages successfully ✅',
            data:messages
        })
    }
}
